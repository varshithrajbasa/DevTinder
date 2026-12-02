const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
    {
        chatId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Chat",
            required: true,
        },
        senderId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        receiverId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        text: {
            type: String,
            required: [true, "Message text is required"],
            trim: true,
            minlength: [1, "Message cannot be empty"],
            maxlength: [2000, "Message cannot exceed 2000 characters"],
        },
        status: {
            type: String,
            enum: {
                values: ["sent", "delivered", "read"],
                message: "{VALUE} is not a supported message status",
            },
            default: "sent",
        },
        readAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    },
);

// Supports cursor pagination for newest-first queries within a chat
messageSchema.index({ chatId: 1, _id: -1 });
messageSchema.index({ chatId: 1, receiverId: 1, status: 1 });

const Message = mongoose.model("Message", messageSchema);

module.exports = Message;
