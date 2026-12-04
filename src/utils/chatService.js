const mongoose = require("mongoose");
const Chat = require("../models/chat");
const Message = require("../models/message");
const User = require("../models/user");
const ConnectionRequest = require("../models/connectionRequest");
const { isUserOnline } = require("../socket/presence");
const { triggerPusherEvent } = require("./pusher");

const resolveIsOnline = (user) =>
    Boolean(user && (isUserOnline(user._id) || user.isOnline));

const DEFAULT_MESSAGE_LIMIT = 20;
const MAX_MESSAGE_LIMIT = 50;
const PARTICIPANT_FIELDS = [
    "firstName",
    "lastName",
    "photoUrl",
    "about",
    "isVerified",
    "isOnline",
    "lastSeen",
];

const createAppError = (statusCode, message) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

/**
 * Clamps requested message batch size to 1..50, defaulting to 20.
 */
const parseMessageLimit = (rawLimit) => {
    const parsed = parseInt(rawLimit, 10);
    if (Number.isNaN(parsed) || parsed < 1) {
        return DEFAULT_MESSAGE_LIMIT;
    }
    return Math.min(parsed, MAX_MESSAGE_LIMIT);
};

const validateUserPairIds = (userId, targetUserId) => {
    if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
        throw createAppError(400, "Invalid target user ID");
    }
    if (userId.toString() === targetUserId.toString()) {
        throw createAppError(400, "Cannot message yourself");
    }
};

/**
 * Verifies the target user exists and shares an accepted connection with userId.
 */
const ensureAcceptedConnection = async (userId, targetUserId) => {
    validateUserPairIds(userId, targetUserId);

    const targetUser = await User.findById(targetUserId)
        .select(PARTICIPANT_FIELDS.join(" "))
        .lean();
    if (!targetUser) {
        throw createAppError(404, "Target user not found");
    }

    const connection = await ConnectionRequest.findOne({
        status: "accepted",
        $or: [
            { fromUserId: userId, toUserId: targetUserId },
            { fromUserId: targetUserId, toUserId: userId },
        ],
    })
        .select("_id")
        .lean();

    if (!connection) {
        throw createAppError(403, "You can only message accepted connections");
    }

    return {
        ...targetUser,
        isOnline: resolveIsOnline(targetUser),
    };
};

const getAcceptedConnectionIds = async (userId) => {
    const connections = await ConnectionRequest.find({
        status: "accepted",
        $or: [{ fromUserId: userId }, { toUserId: userId }],
    })
        .select("fromUserId toUserId")
        .lean();

    const idStr = userId.toString();
    return connections.map((conn) =>
        conn.fromUserId.toString() === idStr
            ? conn.toUserId.toString()
            : conn.fromUserId.toString(),
    );
};

const getOrCreateChat = async (userIdA, userIdB) => {
    const participantsKey = Chat.buildParticipantsKey(userIdA, userIdB);
    const participants = [userIdA, userIdB].sort((a, b) =>
        a.toString().localeCompare(b.toString()),
    );

    return Chat.findOneAndUpdate(
        { participantsKey },
        { $setOnInsert: { participants, participantsKey } },
        { upsert: true, new: true },
    );
};

const saveMessage = async ({ senderId, receiverId, text }) => {
    if (typeof text !== "string" || !text.trim()) {
        throw createAppError(400, "Message text is required");
    }
    const trimmedText = text.trim();
    if (trimmedText.length > 2000) {
        throw createAppError(400, "Message cannot exceed 2000 characters");
    }

    const targetUser = await ensureAcceptedConnection(senderId, receiverId);
    const chat = await getOrCreateChat(senderId, receiverId);

    const status = targetUser.isOnline ? "delivered" : "sent";
    const message = await Message.create({
        chatId: chat._id,
        senderId,
        receiverId,
        text: trimmedText,
        status,
    });

    await Chat.findByIdAndUpdate(chat._id, {
        lastMessage: message._id,
        lastMessageAt: message.createdAt,
    });

    return { chat, message: message.toObject() };
};

/**
 * Fetches 20-50 messages at a time for a chat, supporting `before` cursor
 * (message ID or ISO timestamp) or `page` fallback for older messages on demand.
 */
const fetchChatMessages = async ({
    userId,
    targetUserId,
    limit,
    before,
    page,
}) => {
    const participant = await ensureAcceptedConnection(userId, targetUserId);
    const parsedLimit = parseMessageLimit(limit);
    const participantsKey = Chat.buildParticipantsKey(userId, targetUserId);
    const chat = await Chat.findOne({ participantsKey }).select("_id").lean();

    if (!chat) {
        return {
            chatId: null,
            participant,
            messages: [],
            pagination: {
                limit: parsedLimit,
                hasMore: false,
                nextCursor: null,
            },
        };
    }

    const query = { chatId: chat._id };
    let skip = 0;

    if (before !== undefined && before !== null && before !== "") {
        if (mongoose.Types.ObjectId.isValid(before)) {
            query._id = { $lt: new mongoose.Types.ObjectId(before) };
        } else {
            const beforeDate = new Date(before);
            if (Number.isNaN(beforeDate.getTime())) {
                throw createAppError(400, "Invalid 'before' cursor");
            }
            query.createdAt = { $lt: beforeDate };
        }
    } else if (page !== undefined && page !== null && page !== "") {
        const parsedPage = parseInt(page, 10);
        if (Number.isNaN(parsedPage) || parsedPage < 1) {
            throw createAppError(400, "Invalid 'page' parameter");
        }
        skip = (parsedPage - 1) * parsedLimit;
    }

    const docs = await Message.find(query)
        .sort({ _id: -1 })
        .skip(skip)
        .limit(parsedLimit + 1)
        .lean();

    const hasMore = docs.length > parsedLimit;
    const sliced = hasMore ? docs.slice(0, parsedLimit) : docs;
    const messages = sliced.reverse();
    const nextCursor =
        hasMore && messages.length > 0 ? messages[0]._id.toString() : null;

    return {
        chatId: chat._id.toString(),
        participant,
        messages,
        pagination: {
            limit: parsedLimit,
            hasMore,
            nextCursor,
        },
    };
};

const markChatMessagesAsRead = async ({ readerId, targetUserId }) => {
    await ensureAcceptedConnection(readerId, targetUserId);
    const participantsKey = Chat.buildParticipantsKey(readerId, targetUserId);
    const chat = await Chat.findOne({ participantsKey }).select("_id").lean();

    if (!chat) {
        return { chatId: null, modifiedCount: 0, readAt: null };
    }

    const readAt = new Date();
    const result = await Message.updateMany(
        {
            chatId: chat._id,
            senderId: targetUserId,
            receiverId: readerId,
            status: { $ne: "read" },
        },
        {
            $set: { status: "read", readAt },
        },
    );

    return {
        chatId: chat._id.toString(),
        modifiedCount: result.modifiedCount,
        readAt,
    };
};

const getUserConversations = async (userId) => {
    const chats = await Chat.find({
        participants: userId,
    })
        .sort({ lastMessageAt: -1, updatedAt: -1 })
        .populate("participants", PARTICIPANT_FIELDS.join(" "))
        .populate("lastMessage")
        .lean();

    if (chats.length === 0) {
        return [];
    }

    const chatIds = chats.map((chat) => chat._id);
    const unreadAggregation = await Message.aggregate([
        {
            $match: {
                chatId: { $in: chatIds },
                receiverId: new mongoose.Types.ObjectId(userId),
                status: { $ne: "read" },
            },
        },
        {
            $group: {
                _id: "$chatId",
                count: { $sum: 1 },
            },
        },
    ]);

    const unreadMap = new Map(
        unreadAggregation.map((item) => [item._id.toString(), item.count]),
    );

    const selfIdStr = userId.toString();
    return chats.map((chat) => {
        const otherParticipant = chat.participants.find(
            (participant) => participant._id.toString() !== selfIdStr,
        );
        return {
            _id: chat._id,
            participant: otherParticipant
                ? {
                      ...otherParticipant,
                      isOnline: resolveIsOnline(otherParticipant),
                  }
                : null,
            lastMessage: chat.lastMessage,
            lastMessageAt: chat.lastMessageAt,
            unreadCount: unreadMap.get(chat._id.toString()) || 0,
        };
    });
};

const updateUserOnlineStatus = async (userId, isOnline, io = null) => {
    const now = new Date();
    const normalizedOnline = Boolean(isOnline);

    await User.findByIdAndUpdate(userId, {
        isOnline: normalizedOnline,
        lastSeen: now,
    });

    const userIdStr = userId.toString();
    const payload = {
        userId: userIdStr,
        isOnline: normalizedOnline,
        lastSeen: now,
    };

    const connectionIds = await getAcceptedConnectionIds(userIdStr);
    if (connectionIds.length > 0) {
        if (io) {
            for (const connId of connectionIds) {
                io.to(`user:${connId}`).emit("userStatus", payload);
            }
        }
        await triggerPusherEvent(
            connectionIds.map((connId) => `private-user-${connId}`),
            "userStatus",
            payload,
        );
    }

    return payload;
};

module.exports = {
    DEFAULT_MESSAGE_LIMIT,
    MAX_MESSAGE_LIMIT,
    PARTICIPANT_FIELDS,
    createAppError,
    resolveIsOnline,
    parseMessageLimit,
    ensureAcceptedConnection,
    getAcceptedConnectionIds,
    getOrCreateChat,
    saveMessage,
    fetchChatMessages,
    markChatMessagesAsRead,
    getUserConversations,
    updateUserOnlineStatus,
};
