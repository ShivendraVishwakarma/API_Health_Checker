
require("dotenv").config();
const sendEmail = require("./config/email");
const express = require("express");
const cors = require("cors");
const { rateLimit } = require("express-rate-limit");

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");

const app = express();
const PORT = process.env.PORT || 5000;

// CORS configuration
app.use(cors({
    origin: "http://localhost:5173"
}));

// Middleware to read JSON data
app.use(express.json());

// Home route
app.get("/", (req, res) => {
    res.status(200).json({
        message: "Backend server is working!"
    });
});

// Health check route
app.get("/health", (req, res) => {
    res.status(200).json({
        message: "Server is healthy!"
    });
});

// Authentication routes
app.use("/api/auth", authRoutes);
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
            "<h2>Email setup successful!</h2><p>Your Nodemailer configuration is working.</p>"
        );

        if (result) {
            return res.status(200).json({
                message: "Test email sent successfully!"
            });
        }

        return res.status(500).json({
            message: "Email sending failed. Check backend terminal."
        });
    });
}
// Start server after database connection
const startServer = async () => {
    try {
        await connectDB();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log("Authentication routes registered!");
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();
