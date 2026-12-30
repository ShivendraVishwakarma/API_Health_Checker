const mongoose = require("mongoose");

const checkResultSchema = new mongoose.Schema({
    monitoredApi: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "MonitoredApi",
        required: true
    },
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    status: {
        type: String,
        enum: ["up", "down"],
        required: true
    },
    responseTimeMs: {
        type: Number,
        default: null
    },
    statusCode: {
        type: Number,
        default: null
    },
    error: {
        type: String,
        default: ""
    },
    checkedAt: {
        type: Date,
        default: Date.now
    }
}, { versionKey: false });

checkResultSchema.index({ checkedAt: 1 }, { expireAfterSeconds: 2592000 });
checkResultSchema.index({ monitoredApi: 1, checkedAt: -1 });
checkResultSchema.index({ owner: 1, checkedAt: -1 });

module.exports = mongoose.model("CheckResult", checkResultSchema);
