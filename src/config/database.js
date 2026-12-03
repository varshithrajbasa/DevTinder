const dns = require("dns");
const mongoose = require("mongoose");

let cachedConnectionPromise = null;

const sanitizeErrorMessage = (message = "") =>
    String(message).replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, "$1***@");

const getMongoUriInfo = () => {
    const uri = process.env.MONGODB_URI;
    if (!uri) {
        return { hasMongoUri: false, mongoUriScheme: null };
    }
    const scheme = uri.includes("://") ? uri.split("://")[0] : "invalid";
    return { hasMongoUri: true, mongoUriScheme: scheme };
};

const connectWithTimeout = () =>
    mongoose.connect(process.env.MONGODB_URI, {
        serverSelectionTimeoutMS: 10000,
    });

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    if (!process.env.MONGODB_URI) {
        throw new Error("MONGODB_URI environment variable is not defined");
    }

    // Reset stale promise if connection is not actively connecting
    if (mongoose.connection.readyState !== 2) {
        cachedConnectionPromise = null;
    }

    if (!cachedConnectionPromise) {
        const uriInfo = getMongoUriInfo();
        console.info("[DB] Initiating MongoDB connection", {
            uriScheme: uriInfo.mongoUriScheme,
            isVercel: Boolean(process.env.VERCEL),
            vercelRegion: process.env.VERCEL_REGION || null,
        });

        cachedConnectionPromise = connectWithTimeout()
            .catch(async (err) => {
                // Fallback to public DNS if the local/ISP resolver refuses SRV lookups
                if (err.message && err.message.includes("querySrv")) {
                    console.warn(
                        "[DB] SRV lookup failed, retrying with public DNS (8.8.8.8, 1.1.1.1):",
                        sanitizeErrorMessage(err.message),
                    );
                    dns.setServers(["8.8.8.8", "1.1.1.1"]);
                    return connectWithTimeout();
                }
                throw err;
            })
            .then((mongooseInstance) => {
                console.info("[DB] MongoDB connected", {
                    host: mongooseInstance.connection.host,
                    dbName: mongooseInstance.connection.name,
                });
                return mongooseInstance.connection;
            })
            .catch((err) => {
                cachedConnectionPromise = null;
                console.error("[DB] MongoDB connection error", {
                    name: err.name,
                    code: err.code || null,
                    message: sanitizeErrorMessage(err.message),
                    reason: err.reason
                        ? sanitizeErrorMessage(err.reason.message || String(err.reason))
                        : null,
                });
                throw err;
            });
    }

    return cachedConnectionPromise;
};

module.exports = connectDB;
module.exports.sanitizeErrorMessage = sanitizeErrorMessage;
module.exports.getMongoUriInfo = getMongoUriInfo;