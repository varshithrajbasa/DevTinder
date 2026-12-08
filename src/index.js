require("dotenv").config();

const http = require("http");
const connectDB = require("./config/database");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const authRoutes = require("./routes/auth");
const authMiddleware = require("./middleware/auth");
const profileRoutes = require("./routes/profile");
const requestRoutes = require("./routes/request");
const userRoutes = require("./routes/user");
const chatRoutes = require("./routes/chat");
const { getHealth } = require("./controllers/health");
const User = require("./models/user");
const initializeSocket = require("./socket");

const app = express();
app.set("trust proxy", 1);
app.use(express.json());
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

app.use("/auth", authRoutes);

app.use(authMiddleware);
app.use("/profile", profileRoutes);
app.use("/request", requestRoutes);
app.use("/user", userRoutes);
app.use("/chat", chatRoutes);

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
