const dns = require("dns");
const mongoose = require("mongoose");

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

    try {
        await connectWithTimeout();
    } catch (err) {
        // Fallback to public DNS if the local/ISP resolver refuses SRV lookups
        if (err.message && err.message.includes("querySrv")) {
            console.warn(
                "[DB] SRV lookup failed, retrying with public DNS (8.8.8.8, 1.1.1.1):",
                sanitizeErrorMessage(err.message),
            );
            dns.setServers(["8.8.8.8", "1.1.1.1"]);
            await connectWithTimeout();
        } else {
            throw err;
        }
    }

    return mongoose.connection;
};

module.exports = connectDB;
module.exports.sanitizeErrorMessage = sanitizeErrorMessage;
module.exports.getMongoUriInfo = getMongoUriInfo;