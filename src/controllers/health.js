const mongoose = require("mongoose");
const connectDB = require("../config/database");
const {
    sanitizeErrorMessage,
    getMongoUriInfo,
} = require("../config/database");
const { isPusherConfigured } = require("../utils/pusher");

const READY_STATE_LABELS = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
};

const getHealth = async (req, res) => {
    const startedAt = Date.now();
    const { hasMongoUri, mongoUriScheme } = getMongoUriInfo();

    const basePayload = {
        timestamp: new Date().toISOString(),
        uptimeSeconds: Number(process.uptime().toFixed(2)),
        environment: {
            nodeVersion: process.version,
            isVercel: Boolean(process.env.VERCEL),
            vercelRegion: process.env.VERCEL_REGION || null,
        },
        envCheck: {
            hasMongoUri,
            mongoUriScheme,
            hasJwtSecret: Boolean(process.env.JWT_SECRET),
            hasAllowedDomains: Boolean(process.env.ALLOWED_DOMAINS),
            hasPusher: isPusherConfigured(),
        },
    };

    try {
        await connectDB();
        await mongoose.connection.db.admin().ping();

        return res.status(200).json({
            status: "ok",
            ...basePayload,
            database: {
                status: READY_STATE_LABELS[mongoose.connection.readyState] || "unknown",
                readyState: mongoose.connection.readyState,
                name: mongoose.connection.name,
                host: mongoose.connection.host,
                ping: "ok",
                latencyMs: Date.now() - startedAt,
            },
        });
    } catch (err) {
        const safeMessage = sanitizeErrorMessage(err.message);
        console.error("[HealthCheck] Database check failed:", {
            name: err.name,
            code: err.code || null,
            message: safeMessage,
            readyState: mongoose.connection.readyState,
            ...basePayload.envCheck,
        });

        return res.status(503).json({
            status: "error",
            ...basePayload,
            database: {
                status: READY_STATE_LABELS[mongoose.connection.readyState] || "disconnected",
                readyState: mongoose.connection.readyState,
                latencyMs: Date.now() - startedAt,
                errorName: err.name || "Error",
                errorCode: err.code || null,
                errorMessage: safeMessage,
            },
        });
    }
};

module.exports = { getHealth };
