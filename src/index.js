require("dotenv").config();

const connectDB = require("./config/database");
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const authRoutes = require("./routes/auth");
const authMiddleware = require("./middleware/auth");
const profileRoutes = require("./routes/profile");
const requestRoutes = require("./routes/request");
const userRoutes = require("./routes/user");

const app = express();
app.use(express.json());
app.use(cookieParser());

const allowedDomains = process.env.ALLOWED_DOMAINS;

app.use(cors({
    origin: allowedDomains,
    credentials: true,
}));

app.get("/api/status", (req, res) => {
    res.send("API is running");
});

app.use("/auth", authRoutes);

app.use(authMiddleware);
app.use("/profile", profileRoutes);
app.use("/request", requestRoutes);
app.use("/user", userRoutes);

connectDB()
    .then(() => {
        console.log("Connected to MongoDB");
        const port = process.env.PORT || 3000;
        app.listen(port, () => {
            console.log(`Server is running on port ${port}`);
        });
    })
    .catch((err) => {
        console.error("Error connecting to MongoDB:", err);
    });
