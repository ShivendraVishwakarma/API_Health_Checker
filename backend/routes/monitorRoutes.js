const express = require("express");
const mongoose = require("mongoose");
const { rateLimit } = require("express-rate-limit");
const authMiddleware = require("../middleware/auMid");
const MonitoredApi = require("../models/MonitoredApi");
const CheckResult = require("../models/CheckResult");
const { parseMonitorUrl, resolvePublicAddresses } = require("../services/urlSafety");
const { runMonitorCheckById } = require("../services/monitorService");

const router = express.Router();
const allowedIntervals = [60, 300, 900, 3600];
const monitorLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many monitoring requests. Try again shortly." }
});

router.use(authMiddleware, monitorLimiter);

const isValidId = (value) => mongoose.Types.ObjectId.isValid(value);
const publicApi = (api) => ({
    id: api._id,
    name: api.name,
    url: api.url,
    intervalSeconds: api.intervalSeconds,
    isActive: api.isActive,
    alertsEnabled: api.alertsEnabled,
    status: api.status,
    responseTimeMs: api.responseTimeMs,
    statusCode: api.statusCode,
    lastError: api.lastError,
    lastCheckedAt: api.lastCheckedAt,
    createdAt: api.createdAt
});

const validateName = (name) => typeof name === "string" && name.trim().length > 0 && name.trim().length <= 80;
const validateInterval = (value) => allowedIntervals.includes(Number(value));

const validatePublicUrl = async (value) => {
    const url = parseMonitorUrl(value);
    try {
        await resolvePublicAddresses(url.hostname);
    } catch (error) {
        if (!error.code) error.code = "URL_INVALID";
        throw error;
    }
    return url.toString();
};

const urlErrorStatus = (error) => ["URL_BLOCKED", "URL_INVALID"].includes(error.code) ? 400 : 500;

router.get("/", async (req, res) => {
    try {
        const apis = await MonitoredApi.find({ owner: req.user.userId }).sort({ createdAt: -1 }).lean();
        return res.json({ apis: apis.map(publicApi) });
    } catch (error) {
        console.error("List monitored APIs failed:", error.message);
        return res.status(500).json({ message: "Could not load monitored APIs" });
    }
});

router.get("/summary", async (req, res) => {
    try {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const [total, healthy, down, recentResults, averageResult] = await Promise.all([
            MonitoredApi.countDocuments({ owner: req.user.userId }),
            MonitoredApi.countDocuments({ owner: req.user.userId, isActive: true, status: "up" }),
            MonitoredApi.countDocuments({ owner: req.user.userId, isActive: true, status: "down" }),
            CheckResult.aggregate([
                { $match: { owner: new mongoose.Types.ObjectId(req.user.userId), checkedAt: { $gte: since } } },
                { $group: { _id: null, total: { $sum: 1 }, successful: { $sum: { $cond: [{ $eq: ["$status", "up"] }, 1, 0] } } } }
            ]),
            CheckResult.aggregate([
                { $match: { owner: new mongoose.Types.ObjectId(req.user.userId), checkedAt: { $gte: since }, status: "up", responseTimeMs: { $ne: null } } },
                { $group: { _id: null, average: { $avg: "$responseTimeMs" } } }
            ])
        ]);
        const checks = recentResults[0] || { total: 0, successful: 0 };
        return res.json({
            total,
            healthy,
            down,
            uptime24h: checks.total ? Number(((checks.successful / checks.total) * 100).toFixed(2)) : null,
            averageResponseTimeMs: averageResult[0] ? Math.round(averageResult[0].average) : null
        });
    } catch (error) {
        console.error("Monitor summary failed:", error.message);
        return res.status(500).json({ message: "Could not load monitoring summary" });
    }
});

router.post("/", async (req, res) => {
    try {
        const { name, url, intervalSeconds = 60, alertsEnabled = true } = req.body || {};
        if (!validateName(name)) return res.status(400).json({ message: "Name must be 1 to 80 characters" });
        if (!validateInterval(intervalSeconds)) return res.status(400).json({ message: "Choose a supported check interval" });
        if (typeof alertsEnabled !== "boolean") return res.status(400).json({ message: "alertsEnabled must be true or false" });

        const normalizedUrl = await validatePublicUrl(url);
        const existingCount = await MonitoredApi.countDocuments({ owner: req.user.userId });
        if (existingCount >= 50) return res.status(409).json({ message: "You can monitor up to 50 APIs" });

        const api = await MonitoredApi.create({
            owner: req.user.userId,
            name: name.trim(),
            url: normalizedUrl,
            intervalSeconds: Number(intervalSeconds),
            alertsEnabled,
            nextCheckAt: new Date(Date.now() + Number(intervalSeconds) * 1000)
        });
        await runMonitorCheckById(api._id);
        const checkedApi = await MonitoredApi.findOne({ _id: api._id, owner: req.user.userId }).lean();
        return res.status(201).json({ api: publicApi(checkedApi) });
    } catch (error) {
        const status = urlErrorStatus(error);
        if (status === 500) console.error("Create monitored API failed:", error.message);
        return res.status(status).json({ message: status === 400 ? error.message : "Could not create monitored API" });
    }
});

router.patch("/:id", async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid API id" });
        const api = await MonitoredApi.findOne({ _id: req.params.id, owner: req.user.userId });
        if (!api) return res.status(404).json({ message: "Monitored API not found" });

        const updates = req.body || {};
        const allowedKeys = ["name", "url", "intervalSeconds", "isActive", "alertsEnabled"];
        if (!Object.keys(updates).length || Object.keys(updates).some((key) => !allowedKeys.includes(key))) {
            return res.status(400).json({ message: "Provide supported API settings to update" });
        }
        let runImmediately = false;
        if (updates.name !== undefined) {
            if (!validateName(updates.name)) return res.status(400).json({ message: "Name must be 1 to 80 characters" });
            api.name = updates.name.trim();
        }
        if (updates.url !== undefined) {
            api.url = await validatePublicUrl(updates.url);
            runImmediately = true;
        }
        if (updates.intervalSeconds !== undefined) {
            if (!validateInterval(updates.intervalSeconds)) return res.status(400).json({ message: "Choose a supported check interval" });
            api.intervalSeconds = Number(updates.intervalSeconds);
            runImmediately = true;
        }
        if (updates.isActive !== undefined) {
            if (typeof updates.isActive !== "boolean") return res.status(400).json({ message: "isActive must be true or false" });
            api.isActive = updates.isActive;
            if (api.isActive) runImmediately = true;
        }
        if (updates.alertsEnabled !== undefined) {
            if (typeof updates.alertsEnabled !== "boolean") return res.status(400).json({ message: "alertsEnabled must be true or false" });
            api.alertsEnabled = updates.alertsEnabled;
        }
        if (runImmediately && api.isActive) {
            api.nextCheckAt = new Date(Date.now() + api.intervalSeconds * 1000);
            if (updates.url !== undefined) {
                api.status = "pending";
                api.responseTimeMs = null;
                api.statusCode = null;
                api.lastError = "";
                api.consecutiveFailures = 0;
                api.alertState = "unknown";
            }
        }
        await api.save();
        if (runImmediately && api.isActive) await runMonitorCheckById(api._id);
        const refreshed = await MonitoredApi.findOne({ _id: api._id, owner: req.user.userId }).lean();
        return res.json({ api: publicApi(refreshed) });
    } catch (error) {
        const status = urlErrorStatus(error);
        if (status === 500) console.error("Update monitored API failed:", error.message);
        return res.status(status).json({ message: status === 400 ? error.message : "Could not update monitored API" });
    }
});

router.delete("/:id", async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid API id" });
        const api = await MonitoredApi.findOneAndDelete({ _id: req.params.id, owner: req.user.userId });
        if (!api) return res.status(404).json({ message: "Monitored API not found" });
        await CheckResult.deleteMany({ monitoredApi: api._id, owner: req.user.userId });
        return res.status(200).json({ message: "Monitored API deleted" });
    } catch (error) {
        console.error("Delete monitored API failed:", error.message);
        return res.status(500).json({ message: "Could not delete monitored API" });
    }
});

router.get("/history", async (req, res) => {
    try {
        const periods = { "24h": 24 * 60 * 60 * 1000, "7d": 7 * 24 * 60 * 60 * 1000, "30d": 30 * 24 * 60 * 60 * 1000 };
        const period = req.query.period || "24h";
        if (!periods[period]) return res.status(400).json({ message: "Choose 24h, 7d, or 30d" });

        const owner = new mongoose.Types.ObjectId(req.user.userId);
        const since = new Date(Date.now() - periods[period]);
        const bucket = period === "24h"
            ? { unit: "minute", binSize: 1 }
            : period === "7d"
                ? { unit: "hour", binSize: 1 }
                : { unit: "hour", binSize: 6 };
        const apis = await MonitoredApi.find({ owner }).select("_id name").sort({ createdAt: 1 }).lean();
        if (!apis.length) return res.json({ series: [], summary: { total: 0, successful: 0, uptime: null } });

        const apiIds = apis.map((api) => api._id);
        const match = { owner, monitoredApi: { $in: apiIds }, checkedAt: { $gte: since } };
        const [results, totals] = await Promise.all([
            CheckResult.aggregate([
                { $match: match },
                { $sort: { checkedAt: 1 } },
                { $group: {
                    _id: {
                        apiId: "$monitoredApi",
                        bucket: { $dateTrunc: { date: "$checkedAt", unit: bucket.unit, binSize: bucket.binSize } }
                    },
                    total: { $sum: 1 },
                    successful: { $sum: { $cond: [{ $eq: ["$status", "up"] }, 1, 0] } },
                    responseTimeMs: { $avg: { $cond: [{ $eq: ["$status", "up"] }, "$responseTimeMs", null] } },
                    lastStatusCode: { $last: "$statusCode" },
                    lastError: { $last: "$error" }
                } },
                { $project: {
                    _id: 0,
                    apiId: "$_id.apiId",
                    checkedAt: "$_id.bucket",
                    status: { $cond: [{ $lt: ["$successful", "$total"] }, "down", "up"] },
                    responseTimeMs: { $cond: [{ $gt: ["$successful", 0] }, { $round: ["$responseTimeMs", 0] }, null] },
                    statusCode: "$lastStatusCode",
                    error: "$lastError"
                } },
                { $sort: { checkedAt: 1 } }
            ]),
            CheckResult.aggregate([
                { $match: match },
                { $group: {
                    _id: "$monitoredApi",
                    total: { $sum: 1 },
                    successful: { $sum: { $cond: [{ $eq: ["$status", "up"] }, 1, 0] } }
                } }
            ])
        ]);

        const resultByApi = new Map();
        for (const result of results) {
            const apiKey = String(result.apiId);
            if (!resultByApi.has(apiKey)) resultByApi.set(apiKey, []);
            resultByApi.get(apiKey).push({
                checkedAt: result.checkedAt,
                status: result.status,
                responseTimeMs: result.responseTimeMs,
                statusCode: result.statusCode,
                error: result.error
            });
        }

        const totalByApi = new Map(totals.map((item) => [String(item._id), item]));
        const series = apis.map((api) => {
            const total = totalByApi.get(String(api._id)) || { total: 0, successful: 0 };
            return {
                id: api._id,
                name: api.name,
                results: resultByApi.get(String(api._id)) || [],
                summary: {
                    total: total.total,
                    successful: total.successful,
                    uptime: total.total ? Number(((total.successful / total.total) * 100).toFixed(2)) : null
                }
            };
        });
        const total = totals.reduce((sum, item) => ({
            total: sum.total + item.total,
            successful: sum.successful + item.successful
        }), { total: 0, successful: 0 });

        return res.json({
            series,
            summary: {
                total: total.total,
                successful: total.successful,
                uptime: total.total ? Number(((total.successful / total.total) * 100).toFixed(2)) : null
            }
        });
    } catch (error) {
        console.error("All API history failed:", error.message);
        return res.status(500).json({ message: "Could not load API history" });
    }
});

router.get("/:id/history", async (req, res) => {
    try {
        if (!isValidId(req.params.id)) return res.status(400).json({ message: "Invalid API id" });
        const api = await MonitoredApi.findOne({ _id: req.params.id, owner: req.user.userId }).select("_id").lean();
        if (!api) return res.status(404).json({ message: "Monitored API not found" });
        const periods = { "24h": 24 * 60 * 60 * 1000, "7d": 7 * 24 * 60 * 60 * 1000, "30d": 30 * 24 * 60 * 60 * 1000 };
        const period = req.query.period || "24h";
        if (!periods[period]) return res.status(400).json({ message: "Choose 24h, 7d, or 30d" });
        const since = new Date(Date.now() - periods[period]);
        const bucket = period === "24h"
            ? { unit: "minute", binSize: 1 }
            : period === "7d"
                ? { unit: "hour", binSize: 1 }
                : { unit: "hour", binSize: 6 };
        const [results, totals] = await Promise.all([
            CheckResult.aggregate([
                { $match: { monitoredApi: api._id, owner: new mongoose.Types.ObjectId(req.user.userId), checkedAt: { $gte: since } } },
                { $sort: { checkedAt: 1 } },
                { $group: {
                    _id: { $dateTrunc: { date: "$checkedAt", unit: bucket.unit, binSize: bucket.binSize } },
                    total: { $sum: 1 },
                    successful: { $sum: { $cond: [{ $eq: ["$status", "up"] }, 1, 0] } },
                    responseTimeMs: { $avg: { $cond: [{ $eq: ["$status", "up"] }, "$responseTimeMs", null] } },
                    lastStatusCode: { $last: "$statusCode" },
                    lastError: { $last: "$error" }
                } },
                { $project: {
                    _id: 0,
                    checkedAt: "$_id",
                    status: { $cond: [{ $lt: ["$successful", "$total"] }, "down", "up"] },
                    responseTimeMs: { $cond: [{ $gt: ["$successful", 0] }, { $round: ["$responseTimeMs", 0] }, null] },
                    statusCode: "$lastStatusCode",
                    error: "$lastError"
                } },
                { $sort: { checkedAt: 1 } }
            ]),
            CheckResult.aggregate([
                { $match: { monitoredApi: api._id, owner: new mongoose.Types.ObjectId(req.user.userId), checkedAt: { $gte: since } } },
                { $group: { _id: null, total: { $sum: 1 }, successful: { $sum: { $cond: [{ $eq: ["$status", "up"] }, 1, 0] } } } }
            ])
        ]);
        const total = totals[0] || { total: 0, successful: 0 };
        return res.json({
            results,
            summary: {
                total: total.total,
                successful: total.successful,
                uptime: total.total ? Number(((total.successful / total.total) * 100).toFixed(2)) : null
            }
        });
    } catch (error) {
        console.error("Monitor history failed:", error.message);
        return res.status(500).json({ message: "Could not load API history" });
    }
});

module.exports = router;
