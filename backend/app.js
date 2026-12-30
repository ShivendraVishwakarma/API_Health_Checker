const express = require("express");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");
const sendEmail = require("./config/email");
const authRoutes = require("./routes/authRoutes");
const monitorRoutes = require("./routes/monitorRoutes");

const app = express();

app.disable("x-powered-by");
// Render sits behind a single trusted proxy; use its forwarded client IP for rate limits.
app.set("trust proxy", process.env.NODE_ENV === "production" ? 1 : false);
app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
});
app.use(cors({
    origin: process.env.FRONTEND_ORIGIN || "http://localhost:5173"
}));
app.use(express.json({ limit: "10kb" }));

app.get("/", (req, res) => {
    res.status(200).json({ message: "API_Health_Checker backend is running" });
});

app.get("/health", (req, res) => {
    res.status(200).json({ message: "Server is healthy" });
});

app.use("/api/auth", authRoutes);
app.use("/api/monitors", monitorRoutes);

if (process.env.NODE_ENV === "development" && process.env.ENABLE_TEST_EMAIL === "true") {
    app.get("/test-email", rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 1,
        standardHeaders: true,
        legacyHeaders: false
    }), async (req, res) => {
        const result = await sendEmail(
            process.env.EMAIL_USER,
            "Test Email - API_Health_Checker",
            "<h2>Email setup successful</h2><p>Your Nodemailer configuration is working.</p>"
        );

        if (result) {
            return res.status(200).json({ message: "Test email sent successfully" });
        }

        return res.status(500).json({ message: "Email sending failed. Check backend terminal." });
    });
}

app.use((req, res) => {
    res.status(404).json({ message: "Route not found" });
});

app.use((error, req, res, next) => {
    if (error.status === 413 || error.type === "entity.too.large") {
        return res.status(413).json({ message: "Request body is too large" });
    }
    if (error instanceof SyntaxError && error.status === 400 && Object.hasOwn(error, "body")) {
        return res.status(400).json({ message: "Request body must be valid JSON" });
    }
    console.error("Unhandled request error:", error.message);
    return res.status(500).json({ message: "Internal server error" });
});

module.exports = app;
