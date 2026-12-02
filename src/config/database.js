const mongoose = require("mongoose");

let cachedConnectionPromise = null;

const connectDB = async () => {
    if (mongoose.connection.readyState === 1) {
        return mongoose.connection;
    }

    if (!cachedConnectionPromise) {
        cachedConnectionPromise = mongoose
            .connect(process.env.MONGODB_URI)
            .then((mongooseInstance) => mongooseInstance.connection)
            .catch((err) => {
                cachedConnectionPromise = null;
                throw err;
            });
    }

    return cachedConnectionPromise;
};

module.exports = connectDB;