const {
    fetchChatMessages,
    getUserConversations,
    markChatMessagesAsRead,
    saveMessage,
} = require("../utils/chatService");

const handleChatError = (res, error, fallbackMessage) => {
    if (error.statusCode) {
        return res.status(error.statusCode).json({ message: error.message });
    }
    console.error(fallbackMessage, error);
    return res.status(500).json({ message: "Internal Server Error" });
};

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

        const io = req.app.get("io");
        if (io) {
            io.to(`user:${targetUserId}`).to(`user:${senderId}`).emit("receiveMessage", {
                chatId: chat._id.toString(),
                message,
            });
        }

        res.status(201).json({
            message: "Message sent successfully",
            chatId: chat._id.toString(),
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

        const io = req.app.get("io");
        if (io && result.modifiedCount > 0) {
            io.to(`user:${targetUserId}`).emit("messagesRead", {
                chatId: result.chatId,
                readBy: readerId,
                readAt: result.readAt,
            });
        }

        res.json({
            message: "Messages marked as read",
            ...result,
        });
    } catch (error) {
        handleChatError(res, error, "Error marking messages as read:");
    }
};

module.exports = {
    getConversations,
    getMessages,
    sendMessage,
    markAsRead,
};
