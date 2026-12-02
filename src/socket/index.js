const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const User = require("../models/user");
const {
    addUserSocket,
    removeUserSocket,
    isUserOnline,
} = require("./presence");
const {
    ensureAcceptedConnection,
    getAcceptedConnectionIds,
    getOrCreateChat,
    saveMessage,
    fetchChatMessages,
    markChatMessagesAsRead,
} = require("../utils/chatService");

const parseCookies = (cookieHeader = "") => {
    const cookies = {};
    for (const part of cookieHeader.split(";")) {
        const idx = part.indexOf("=");
        if (idx === -1) continue;
        const key = part.slice(0, idx).trim();
        const rawVal = part.slice(idx + 1).trim();
        if (!key) continue;
        try {
            cookies[key] = decodeURIComponent(rawVal);
        } catch {
            cookies[key] = rawVal;
        }
    }
    return cookies;
};

const extractSocketToken = (socket) => {
    const authToken = socket.handshake.auth?.token;
    if (authToken) return authToken;

    const authHeader = socket.handshake.headers?.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
        return authHeader.slice(7).trim();
    }

    const cookies = parseCookies(socket.handshake.headers?.cookie);
    return cookies.token || null;
};

const respond = (socket, callback, eventName, payload) => {
    if (typeof callback === "function") {
        callback(payload);
    } else if (eventName) {
        socket.emit(eventName, payload);
    }
};

const respondError = (socket, callback, error, eventName = "chatError") => {
    const statusCode = error.statusCode || 500;
    const message = error.statusCode ? error.message : "Internal Server Error";
    if (!error.statusCode) {
        console.error("Socket error:", error);
    }
    respond(socket, callback, eventName, { ok: false, statusCode, message });
};

const broadcastUserStatus = async (io, userId, isOnline, lastSeen) => {
    try {
        const connectionIds = await getAcceptedConnectionIds(userId);
        for (const connId of connectionIds) {
            io.to(`user:${connId}`).emit("userStatus", {
                userId,
                isOnline,
                lastSeen,
            });
        }
    } catch (error) {
        console.error("Error broadcasting user status:", error);
    }
};

const handleTypingEvent = async (socket, io, eventName, payload, callback) => {
    try {
        const userId = socket.user._id.toString();
        const { targetUserId } = payload || {};
        await ensureAcceptedConnection(userId, targetUserId);
        io.to(`user:${targetUserId}`).emit(eventName, {
            userId,
            targetUserId,
        });
        respond(socket, callback, null, { ok: true });
    } catch (error) {
        respondError(socket, callback, error);
    }
};

const initializeSocket = (httpServer, corsOrigin) => {
    const io = new Server(httpServer, {
        cors: {
            origin: corsOrigin,
            credentials: true,
        },
    });

    io.use(async (socket, next) => {
        try {
            const token = extractSocketToken(socket);
            if (!token) {
                return next(new Error("Unauthorized"));
            }
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            const user = await User.findById(decoded._id).select("-password");
            if (!user) {
                return next(new Error("User not found"));
            }
            socket.user = user;
            return next();
        } catch {
            return next(new Error("Unauthorized"));
        }
    });

    io.on("connection", async (socket) => {
        const userId = socket.user._id.toString();
        socket.join(`user:${userId}`);

        const { isFirstConnection } = addUserSocket(userId, socket.id);
        const now = new Date();

        try {
            const connectionIds = await getAcceptedConnectionIds(userId);
            socket.emit("onlineUsers", {
                onlineUserIds: connectionIds.filter((id) => isUserOnline(id)),
            });

            if (isFirstConnection) {
                await User.findByIdAndUpdate(userId, {
                    isOnline: true,
                    lastSeen: now,
                });
                await broadcastUserStatus(io, userId, true, now);
            }
        } catch (error) {
            console.error("Error initializing socket connection:", error);
        }

        socket.on("joinChat", async (payload, callback) => {
            try {
                const { targetUserId } = payload || {};
                const participant = await ensureAcceptedConnection(
                    userId,
                    targetUserId,
                );
                const chat = await getOrCreateChat(userId, targetUserId);
                const chatId = chat._id.toString();
                socket.join(`chat:${chatId}`);
                respond(socket, callback, "chatJoined", {
                    ok: true,
                    chatId,
                    participant,
                });
            } catch (error) {
                respondError(socket, callback, error);
            }
        });

        socket.on("sendMessage", async (payload, callback) => {
            try {
                const { targetUserId, text } = payload || {};
                const { chat, message } = await saveMessage({
                    senderId: userId,
                    receiverId: targetUserId,
                    text,
                });
                const chatId = chat._id.toString();

                io.to(`user:${targetUserId}`)
                    .to(`user:${userId}`)
                    .emit("receiveMessage", { chatId, message });

                respond(socket, callback, null, {
                    ok: true,
                    chatId,
                    message,
                });
            } catch (error) {
                respondError(socket, callback, error);
            }
        });

        socket.on("fetchMessages", async (payload, callback) => {
            try {
                const { targetUserId, limit, before, page } = payload || {};
                const result = await fetchChatMessages({
                    userId,
                    targetUserId,
                    limit,
                    before,
                    page,
                });
                respond(socket, callback, "messagesFetched", {
                    ok: true,
                    ...result,
                });
            } catch (error) {
                respondError(socket, callback, error);
            }
        });

        socket.on("markAsRead", async (payload, callback) => {
            try {
                const { targetUserId } = payload || {};
                const result = await markChatMessagesAsRead({
                    readerId: userId,
                    targetUserId,
                });
                if (result.modifiedCount > 0) {
                    io.to(`user:${targetUserId}`).emit("messagesRead", {
                        chatId: result.chatId,
                        readBy: userId,
                        readAt: result.readAt,
                    });
                }
                respond(socket, callback, null, { ok: true, ...result });
            } catch (error) {
                respondError(socket, callback, error);
            }
        });

        socket.on("typing", (payload, callback) =>
            handleTypingEvent(socket, io, "typing", payload, callback),
        );

        socket.on("stopTyping", (payload, callback) =>
            handleTypingEvent(socket, io, "stopTyping", payload, callback),
        );

        socket.on("getOnlineStatus", async (payload, callback) => {
            try {
                const { userIds } = payload || {};
                const connectionIds = await getAcceptedConnectionIds(userId);
                const allowedSet = new Set(connectionIds);
                const targetIds = Array.isArray(userIds)
                    ? userIds
                          .map((id) => id.toString())
                          .filter((id) => allowedSet.has(id))
                    : connectionIds;

                const users = await User.find({ _id: { $in: targetIds } })
                    .select("_id lastSeen")
                    .lean();

                const statuses = users.map((u) => ({
                    userId: u._id.toString(),
                    isOnline: isUserOnline(u._id),
                    lastSeen: u.lastSeen,
                }));

                respond(socket, callback, "onlineStatus", {
                    ok: true,
                    statuses,
                });
            } catch (error) {
                respondError(socket, callback, error);
            }
        });

        socket.on("disconnect", async () => {
            const { isLastConnection } = removeUserSocket(userId, socket.id);
            if (!isLastConnection) return;

            const lastSeen = new Date();
            try {
                await User.findByIdAndUpdate(userId, {
                    isOnline: false,
                    lastSeen,
                });
                await broadcastUserStatus(io, userId, false, lastSeen);
            } catch (error) {
                console.error("Error updating offline status:", error);
            }
        });
    });

    return io;
};

module.exports = initializeSocket;
