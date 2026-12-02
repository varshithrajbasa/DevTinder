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
const User = require("./models/user");
const initializeSocket = require("./socket");

const app = express();
app.use(express.json());
app.use(cookieParser());

const rawAllowedDomains = process.env.ALLOWED_DOMAINS;
const allowedDomains =
    rawAllowedDomains && rawAllowedDomains.includes(",")
        ? rawAllowedDomains.split(",").map((domain) => domain.trim())
        : rawAllowedDomains;

app.use(cors({
    origin: allowedDomains,
    credentials: true,
}));

app.get("/api/status", (req, res) => {
    res.send("API is running");
});

// Ensure MongoDB is connected before handling requests in serverless environments
app.use(async (req, res, next) => {
    try {
        await connectDB();
        next();
    } catch (err) {
        console.error("Error connecting to MongoDB:", err);
        res.status(500).json({ message: "Database connection failed" });
    }
});

app.use("/auth", authRoutes);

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
