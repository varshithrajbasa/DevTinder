require("dotenv").config();

const http = require("http");
const mongoose = require("mongoose");
const connectDB = require("./config/database");
const { sanitizeErrorMessage } = require("./config/database");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const authRoutes = require("./routes/auth");
const authMiddleware = require("./middleware/auth");
const profileRoutes = require("./routes/profile");
const requestRoutes = require("./routes/request");
const userRoutes = require("./routes/user");
const chatRoutes = require("./routes/chat");
const { handlePusherWebhook } = require("./controllers/chat");
const { getHealth } = require("./controllers/health");
const User = require("./models/user");
const initializeSocket = require("./socket");

const app = express();
app.use(
    express.json({
        verify: (req, _res, buf) => {
            req.rawBody = buf.toString();
        },
    }),
);
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

const normalizeOrigin = (value) =>
    value
        .trim()
        .replace(/^['"]|['"]$/g, "")
        .replace(/\/+$/, "");

const parseAllowedOrigins = (raw = "") =>
    raw
        .split(",")
        .map(normalizeOrigin)
        .filter(Boolean);

const allowedDomains = parseAllowedOrigins(process.env.ALLOWED_DOMAINS);

app.use(cors({
    origin: (requestOrigin, callback) => {
        if (!requestOrigin || allowedDomains.includes(requestOrigin)) {
            return callback(null, true);
        }
        console.warn("[CORS] Blocked origin:", {
            requestOrigin,
            allowedDomains,
        });
        return callback(null, false);
    },
    credentials: true,
}));

app.get("/api/status", (req, res) => {
    res.send("API is running");
});

app.get("/health", getHealth);

// Ensure MongoDB is connected before handling requests in serverless environments
app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (err) {
        console.error("[DBMiddleware] Error connecting to MongoDB:", {
            method: req.method,
            path: req.originalUrl,
            errorName: err.name,
            errorCode: err.code || null,
            errorMessage: sanitizeErrorMessage(err.message),
            readyState: mongoose.connection.readyState,
        });
        res.status(500).json({ message: "Database connection failed" });
    }
});

app.use("/auth", authRoutes);
app.post("/webhooks/pusher", handlePusherWebhook);

app.use(authMiddleware);
app.use("/profile", profileRoutes);
app.use("/request", requestRoutes);
app.use("/user", userRoutes);
app.use("/chat", chatRoutes);

if (require.main === module && !process.env.VERCEL) {
    const server = http.createServer(app);
    const io = initializeSocket(server, allowedDomains);
    app.set("io", io);

    connectDB()
        .then(async () => {
            console.log("Connected to MongoDB");
            await User.updateMany({ isOnline: true }, { $set: { isOnline: false } });
            const port = process.env.PORT || 3000;
            server.listen(port, () => {
                console.log(`Server is running on port ${port}`);
            });
        })
        .catch((err) => {
            console.error("Error connecting to MongoDB:", err);
        });
}

module.exports = app;
