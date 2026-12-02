const dns = require("dns");
const mongoose = require("mongoose");

let cachedConnectionPromise = null;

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
        cachedConnectionPromise = connectWithTimeout()
            .catch(async (err) => {
                // Fallback to public DNS if the local/ISP resolver refuses SRV lookups
                if (err.message && err.message.includes("querySrv")) {
                    dns.setServers(["8.8.8.8", "1.1.1.1"]);
                    return connectWithTimeout();
                }
                throw err;
            })
            .then((mongooseInstance) => mongooseInstance.connection)
            .catch((err) => {
                cachedConnectionPromise = null;
                throw err;
            });
    }

    return cachedConnectionPromise;
};

module.exports = connectDB;