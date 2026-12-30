const MonitoredApi = require("../models/MonitoredApi");
const CheckResult = require("../models/CheckResult");
const User = require("../models/User");
const sendEmail = require("../config/email");
const { checkPublicUrl } = require("./urlSafety");

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));

const sendStatusAlert = async (api, status, result) => {
    if (!api.alertsEnabled) return;
    const user = await User.findById(api.owner).select("email name");
    if (!user?.email) return;

    const isDown = status === "down";
    const subject = isDown
        ? `API alert: ${api.name} is unavailable`
        : `API recovered: ${api.name} is available`;
    const detail = isDown
        ? (result.error || "The endpoint returned an unsuccessful status.")
        : `The endpoint responded with HTTP ${result.statusCode}.`;
    const html = `<h2>${isDown ? "API is unavailable" : "API has recovered"}</h2>` +
        `<p>Hello ${escapeHtml(user.name)},</p>` +
        `<p><strong>${escapeHtml(api.name)}</strong> (${escapeHtml(api.url)}) ` +
        `${isDown ? "is currently unavailable" : "is available again"}.</p>` +
        `<p>${escapeHtml(detail)}</p>`;

    const sent = await sendEmail(user.email, subject, html);
    if (!sent) console.warn(`Status alert email could not be sent for monitor ${api._id}`);
};

const runMonitorCheckById = async (monitorId) => {
    const api = await MonitoredApi.findOne({ _id: monitorId, isActive: true });
    if (!api) return null;

    let result;
    try {
        result = await checkPublicUrl(api.url);
    } catch (error) {
        result = {
            status: "down",
            statusCode: null,
            responseTimeMs: null,
            error: String(error.message || "Check failed").slice(0, 500)
        };
    }

    const checkedAt = new Date();
    const previousAlertState = api.alertState;
    const consecutiveFailures = result.status === "down" ? api.consecutiveFailures + 1 : 0;
    let nextAlertState = previousAlertState;
    let alertStatusToSend = null;

    if (result.status === "up") {
        if (previousAlertState === "down") {
            nextAlertState = "up";
            if (api.alertsEnabled) alertStatusToSend = "up";
        } else if (previousAlertState === "unknown") {
            nextAlertState = "up";
        }
    } else if (api.alertsEnabled && consecutiveFailures >= 2 && previousAlertState !== "down") {
        nextAlertState = "down";
        alertStatusToSend = "down";
    }

    await Promise.all([
        CheckResult.create({
            monitoredApi: api._id,
            owner: api.owner,
            status: result.status,
            responseTimeMs: result.responseTimeMs,
            statusCode: result.statusCode,
            error: result.error,
            checkedAt
        }),
        MonitoredApi.updateOne({ _id: api._id }, {
            $set: {
                status: result.status,
                responseTimeMs: result.responseTimeMs,
                statusCode: result.statusCode,
                lastError: result.error,
                lastCheckedAt: checkedAt,
                nextCheckAt: new Date(checkedAt.getTime() + api.intervalSeconds * 1000),
                consecutiveFailures,
                alertState: nextAlertState
            }
        })
    ]);

    if (alertStatusToSend) {
        try {
            await sendStatusAlert(api, alertStatusToSend, result);
        } catch (error) {
            console.error(`Status alert failed for monitor ${api._id}:`, error.message);
        }
    }

    return { ...result, checkedAt };
};

module.exports = { runMonitorCheckById };
