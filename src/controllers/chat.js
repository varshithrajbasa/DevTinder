const {
    createAppError,
    ensureAcceptedConnection,
    fetchChatMessages,
    getUserConversations,
    markChatMessagesAsRead,
    saveMessage,
    updateUserOnlineStatus,
} = require("../utils/chatService");
const {
    authorizePusherChannel,
    getPublicPusherConfig,
    isPusherConfigured,
    triggerPusherEvent,
    verifyPusherWebhook,
} = require("../utils/pusher");

const handleChatError = (res, error, fallbackMessage) => {
    if (error.statusCode) {
        return res.status(error.statusCode).json({ message: error.message });
    }
    console.error(fallbackMessage, error);
    return res.status(500).json({ message: "Internal Server Error" });
};

const buildPresenceData = (user) => ({
    user_id: user._id.toString(),
    user_info: {
        firstName: user.firstName,
        lastName: user.lastName,
        photoUrl: user.photoUrl || null,
    },
});

const getConversations = async (req, res) => {
    try {
        const conversations = await getUserConversations(req.user._id);
        res.json({ conversations });
    } catch (error) {
        handleChatError(res, error, "Error fetching conversations:");
    }
};

const getMessages = async (req, res) => {
    try {
        const { targetUserId } = req.params;
        const { limit, before, page } = req.query;
        const result = await fetchChatMessages({
            userId: req.user._id,
            targetUserId,
            limit,
            before,
            page,
        });
        res.json(result);
    } catch (error) {
        handleChatError(res, error, "Error fetching messages:");
    }
};

const sendMessage = async (req, res) => {
    try {
        const { targetUserId } = req.params;
        const { text } = req.body;
        const senderId = req.user._id.toString();

        const { chat, message } = await saveMessage({
            senderId: req.user._id,
            receiverId: targetUserId,
            text,
        });

        const chatId = chat._id.toString();
        const eventPayload = { chatId, message };

        const io = req.app.get("io");
        if (io) {
            io.to(`user:${targetUserId}`).to(`user:${senderId}`).emit("receiveMessage", eventPayload);
        }

        await triggerPusherEvent(
            [`private-user-${targetUserId}`, `private-user-${senderId}`],
            "receiveMessage",
            eventPayload,
        );

        res.status(201).json({
            message: "Message sent successfully",
            chatId,
            data: message,
        });
    } catch (error) {
        handleChatError(res, error, "Error sending message:");
    }
};

const markAsRead = async (req, res) => {
    try {
        const { targetUserId } = req.params;
        const readerId = req.user._id.toString();
        const result = await markChatMessagesAsRead({
            readerId: req.user._id,
            targetUserId,
        });

        if (result.modifiedCount > 0) {
            const readPayload = {
                chatId: result.chatId,
                readBy: readerId,
                readAt: result.readAt,
            };
            const io = req.app.get("io");
            if (io) {
                io.to(`user:${targetUserId}`).emit("messagesRead", readPayload);
            }
            await triggerPusherEvent(
                `private-user-${targetUserId}`,
                "messagesRead",
                readPayload,
            );
        }

        res.json({
            message: "Messages marked as read",
            ...result,
        });
    } catch (error) {
        handleChatError(res, error, "Error marking messages as read:");
    }
};

const sendTypingIndicator = async (req, res) => {
    try {
        const { targetUserId } = req.params;
        const userId = req.user._id.toString();
        const isTyping = req.body?.isTyping !== false;

        await ensureAcceptedConnection(userId, targetUserId);
        const eventName = isTyping ? "typing" : "stopTyping";
        const payload = { userId, targetUserId };

        const io = req.app.get("io");
        if (io) {
            io.to(`user:${targetUserId}`).emit(eventName, payload);
        }
        await triggerPusherEvent(`private-user-${targetUserId}`, eventName, payload);

        res.json({ ok: true, event: eventName });
    } catch (error) {
        handleChatError(res, error, "Error sending typing indicator:");
    }
};

const updatePresence = async (req, res) => {
    try {
        const isOnline = req.body?.isOnline !== false;
        const status = await updateUserOnlineStatus(
            req.user._id,
            isOnline,
            req.app.get("io"),
        );
        res.json({ message: "Presence updated", ...status });
    } catch (error) {
        handleChatError(res, error, "Error updating presence:");
    }
};

const getPusherConfig = (req, res) => {
    const userId = req.user._id.toString();
    res.json({
        ...getPublicPusherConfig(),
        channel: `private-user-${userId}`,
        presenceChannel: "presence-online",
    });
};

const authenticatePusherChannel = async (req, res) => {
    try {
        if (!isPusherConfigured()) {
            throw createAppError(503, "Pusher is not configured on the server");
        }

        const socketId = req.body?.socket_id;
        const channelName = req.body?.channel_name;
        if (!socketId || !channelName) {
            throw createAppError(400, "Missing socket_id or channel_name");
        }

        const userId = req.user._id.toString();
        let presenceData = null;

        if (channelName === `private-user-${userId}`) {
            await updateUserOnlineStatus(userId, true, req.app.get("io"));
        } else if (channelName === "presence-online") {
            presenceData = buildPresenceData(req.user);
            await updateUserOnlineStatus(userId, true, req.app.get("io"));
        } else if (
            channelName.startsWith("private-chat-") ||
            channelName.startsWith("presence-chat-")
        ) {
            const prefix = channelName.startsWith("presence-chat-")
                ? "presence-chat-"
                : "private-chat-";
            const parts = channelName.slice(prefix.length).split("_");
            if (parts.length !== 2 || !parts.includes(userId)) {
                throw createAppError(403, "Not authorized for this chat channel");
            }
            const targetUserId = parts[0] === userId ? parts[1] : parts[0];
            await ensureAcceptedConnection(userId, targetUserId);

            if (prefix === "presence-chat-") {
                presenceData = buildPresenceData(req.user);
            }
        } else {
            throw createAppError(403, "Forbidden channel");
        }

        try {
            const authResponse = authorizePusherChannel(
                socketId,
                channelName,
                presenceData,
            );
            return res.json(authResponse);
        } catch (err) {
            throw createAppError(400, err.message);
        }
    } catch (error) {
        handleChatError(res, error, "Error authorizing Pusher channel:");
    }
};

const handlePusherWebhook = async (req, res) => {
    try {
        if (!isPusherConfigured()) {
            return res.status(503).json({ message: "Pusher is not configured" });
        }

        const rawBody =
            typeof req.rawBody === "string"
                ? req.rawBody
                : JSON.stringify(req.body || {});
        const data = verifyPusherWebhook({
            rawBody,
            headers: req.headers,
        });

        if (!data) {
            return res.status(401).json({ message: "Invalid Pusher webhook signature" });
        }

        const events = Array.isArray(data.events) ? data.events : [];
        for (const event of events) {
            const channel = event.channel || "";
            if (!channel.startsWith("private-user-")) continue;

            const userId = channel.slice("private-user-".length);
            if (!userId) continue;

            if (event.name === "channel_occupied") {
                await updateUserOnlineStatus(userId, true, req.app.get("io"));
            } else if (event.name === "channel_vacated") {
                await updateUserOnlineStatus(userId, false, req.app.get("io"));
            }
        }

        return res.json({ received: true });
    } catch (error) {
        handleChatError(res, error, "Error processing Pusher webhook:");
    }
};

module.exports = {
    getConversations,
    getMessages,
    sendMessage,
    markAsRead,
    sendTypingIndicator,
    updatePresence,
    getPusherConfig,
    authenticatePusherChannel,
    handlePusherWebhook,
};
