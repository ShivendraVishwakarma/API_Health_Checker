
const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { rateLimit } = require("express-rate-limit");
const User = require("../models/User");
const authMiddleware = require("../middleware/auMid");
const sendEmail = require("../config/email");

const router = express.Router();

const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
}[character]));

const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many registration attempts. Please try again later." }
});

const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many login attempts. Please try again later." }
});

// Test authentication route
router.get("/test", (req, res) => {
    res.status(200).json({
        message: "Authentication routes are working!"
    });
});

// User registration route
router.post("/register", registerLimiter, async (req, res) => {
    try {
        const body = req.body;
        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return res.status(400).json({
                message: "Please provide name, email and password"
            });
        }

        const { name, email, password } = body;
        if (typeof name !== "string" || typeof email !== "string" || typeof password !== "string") {
            return res.status(400).json({
                message: "Please provide name, email and password"
            });
        }

        const normalizedName = name.trim();
        const normalizedEmail = email.toLowerCase().trim();
        const passwordLength = Buffer.byteLength(password, "utf8");

        if (
            normalizedName.length < 1 ||
            normalizedName.length > 100 ||
            normalizedEmail.length > 254 ||
            !emailPattern.test(normalizedEmail) ||
            passwordLength < 8 ||
            passwordLength > 72
        ) {
            return res.status(400).json({
                message: "Name, email or password does not meet the required format or length"
            });
        }

        const existingUser = await User.findOne({
            email: normalizedEmail
        });

        if (existingUser) {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            name: normalizedName,
            email: normalizedEmail,
            password: hashedPassword
        });

        await newUser.save();

        // Send welcome email to the newly registered user
        const welcomeEmail = sendEmail(
            newUser.email,
            "Welcome to API_Health_Checker!",
            `
                <h2>Welcome, ${escapeHtml(newUser.name)}!</h2>
                <p>Your account has been created successfully.</p>
                <p>Thank you for registering with us.</p>
                <p>Regards,<br>API_Health_Checker Team</p>
            `
        );

        // Send new registration notification to admin
        const adminEmail = sendEmail(
            process.env.ADMIN_EMAIL,
            "New User Registration",
            `
                <h2>New User Registered</h2>
                <p>A new user has registered successfully.</p>
                <p><strong>Name:</strong> ${escapeHtml(newUser.name)}</p>
                <p><strong>Email:</strong> ${escapeHtml(newUser.email)}</p>
                <p><strong>Registration Date:</strong> ${newUser.createdAt}</p>
            `
        );

        // Wait for both email attempts without cancelling registration
        const [welcomeResult, adminResult] = await Promise.all([
            welcomeEmail,
            adminEmail
        ]);

        console.log("Welcome email status:", welcomeResult);
        console.log("Admin email status:", adminResult);

        return res.status(201).json({
            message: "User registered successfully!",
            user: {
                id: newUser._id,
                name: newUser.name,
                email: newUser.email
            }
        });

    } catch (error) {
        console.error("Registration error:", error.message);

        if (error.code === 11000) {
            return res.status(409).json({
                message: "Email already registered"
            });
        }

        return res.status(500).json({
            message: "Internal server error"
        });
    }
});

// User login route
router.post("/login", loginLimiter, async (req, res) => {
    try {
        const body = req.body;
        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return res.status(400).json({
                message: "Please provide email and password"
            });
        }

        const { email, password } = body;
        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                message: "Please provide email and password"
            });
        }

        const normalizedEmail = email.toLowerCase().trim();
        if (
            normalizedEmail.length > 254 ||
            !emailPattern.test(normalizedEmail) ||
            Buffer.byteLength(password, "utf8") > 72
        ) {
            return res.status(400).json({
                message: "Email or password does not meet the required format or length"
            });
        }

        const user = await User.findOne({
            email: normalizedEmail
        });

        if (!user) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const isPasswordCorrect = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordCorrect) {
            return res.status(401).json({
                message: "Invalid email or password"
            });
        }

        const token = jwt.sign(
            { userId: user._id },
            process.env.JWT_SECRET,
            { expiresIn: "1h" }
        );

        return res.status(200).json({
            message: "Login successful!",
            token: token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Login error:", error.message);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
});

// Protected dashboard route
router.get("/dashboard", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId)
            .select("-password");

        if (!user) {
            return res.status(404).json({
                message: "User not found"
            });
        }

        return res.status(200).json({
            message: "Welcome to your dashboard!",
            user: {
                id: user._id,
                name: user.name,
                email: user.email
            }
        });

    } catch (error) {
        console.error("Dashboard error:", error.message);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
});

module.exports = router;
