
require("dotenv").config();
const connectDB = require("./config/db");
const app = require("./app");
const { startMonitorScheduler } = require("./services/monitorScheduler");
const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is required in backend/.env");
        }
        if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
            throw new Error("JWT_SECRET must be set to at least 32 characters in backend/.env");
        }

        await connectDB();
        const server = app.listen(PORT);
        await new Promise((resolve, reject) => {
            server.once("listening", resolve);
            server.once("error", reject);
        });
        console.log(`Server running on port ${PORT}`);
        console.log("Authentication and monitoring routes registered");
        const stopScheduler = startMonitorScheduler();

        const shutdown = async () => {
            stopScheduler();
            server.close(async () => {
                const mongoose = require("mongoose");
                await mongoose.disconnect();
                process.exit(0);
            });
        };
        process.once("SIGINT", shutdown);
        process.once("SIGTERM", shutdown);
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();
