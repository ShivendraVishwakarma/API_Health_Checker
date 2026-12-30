const MonitoredApi = require("../models/MonitoredApi");
const { runMonitorCheckById } = require("./monitorService");

const SCHEDULER_POLL_MS = 15000;
const MAX_CHECKS_PER_PASS = 50;
const MAX_CONCURRENT_CHECKS = 5;

const runPool = async (items, workerCount, worker) => {
    let nextIndex = 0;
    const workers = Array.from({ length: Math.min(workerCount, items.length) }, async () => {
        while (nextIndex < items.length) {
            const currentIndex = nextIndex;
            nextIndex += 1;
            try {
                await worker(items[currentIndex]);
            } catch (error) {
                console.error("Scheduled API check failed:", error.message);
            }
        }
    });
    await Promise.all(workers);
};

const startMonitorScheduler = () => {
    let passRunning = false;
    const runPass = async () => {
        if (passRunning) return;
        passRunning = true;
        try {
            const due = await MonitoredApi.find({
                isActive: true,
                nextCheckAt: { $lte: new Date() }
            }).sort({ nextCheckAt: 1 }).limit(MAX_CHECKS_PER_PASS).select("_id").lean();

            await runPool(due, MAX_CONCURRENT_CHECKS, ({ _id }) => runMonitorCheckById(_id));
        } catch (error) {
            console.error("Monitor scheduler pass failed:", error.message);
        } finally {
            passRunning = false;
        }
    };

    void runPass();
    const timer = setInterval(() => void runPass(), SCHEDULER_POLL_MS);
    timer.unref?.();
    console.log("API monitor scheduler started");
    return () => clearInterval(timer);
};

module.exports = { startMonitorScheduler };
