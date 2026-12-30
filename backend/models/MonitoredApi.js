const mongoose = require("mongoose");

const monitoredApiSchema = new mongoose.Schema({
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 80
    },
    url: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2048
    },
    intervalSeconds: {
        type: Number,
        enum: [60, 300, 900, 3600],
        default: 60,
        required: true
    },
    isActive: {
        type: Boolean,
        default: true
    },
    alertsEnabled: {
        type: Boolean,
        default: true
    },
    status: {
        type: String,
        enum: ["pending", "up", "down"],
        default: "pending"
    },
    responseTimeMs: {
        type: Number,
        default: null
    },
    statusCode: {
        type: Number,
        default: null
    },
    lastError: {
        type: String,
        default: ""
    },
    lastCheckedAt: {
        type: Date,
        default: null
    },
    nextCheckAt: {
        type: Date,
        default: Date.now
    },
    consecutiveFailures: {
        type: Number,
        default: 0
    },
    alertState: {
        type: String,
        enum: ["unknown", "up", "down"],
        default: "unknown"
    }
}, { timestamps: true });

monitoredApiSchema.index({ owner: 1, createdAt: -1 });
monitoredApiSchema.index({ isActive: 1, nextCheckAt: 1 });

module.exports = mongoose.model("MonitoredApi", monitoredApiSchema);
