const onlineUsers = new Map();

/**
 * Registers a socket connection for a user.
 * Returns true if this is the user's first active socket.
 */
const addUserSocket = (userId, socketId) => {
    const key = userId.toString();
    let sockets = onlineUsers.get(key);
    const isFirstConnection = !sockets || sockets.size === 0;
    if (!sockets) {
        sockets = new Set();
        onlineUsers.set(key, sockets);
    }
    sockets.add(socketId);
    return { isFirstConnection };
};

/**
 * Unregisters a socket connection for a user.
 * Returns true if this was the user's last active socket.
 */
const removeUserSocket = (userId, socketId) => {
    const key = userId.toString();
    const sockets = onlineUsers.get(key);
    if (!sockets) {
        return { isLastConnection: false };
    }
    sockets.delete(socketId);
    if (sockets.size === 0) {
        onlineUsers.delete(key);
        return { isLastConnection: true };
    }
    return { isLastConnection: false };
};

const isUserOnline = (userId) => {
    if (!userId) return false;
    const sockets = onlineUsers.get(userId.toString());
    return Boolean(sockets && sockets.size > 0);
};

const getOnlineUserIds = () => Array.from(onlineUsers.keys());

module.exports = {
    addUserSocket,
    removeUserSocket,
    isUserOnline,
    getOnlineUserIds,
};
