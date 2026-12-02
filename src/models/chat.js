const mongoose = require("mongoose");

const chatSchema = new mongoose.Schema(
    {
        participants: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
                required: true,
            },
        ],
        participantsKey: {
            type: String,
            required: true,
            unique: true,
        },
        lastMessage: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Message",
            default: null,
        },
        lastMessageAt: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    },
);

chatSchema.index({ participants: 1, lastMessageAt: -1 });

/**
 * Builds a canonical key for a pair of participant IDs regardless of order.
 */
chatSchema.statics.buildParticipantsKey = function (userIdA, userIdB) {
    return [userIdA.toString(), userIdB.toString()].sort().join("_");
};

const Chat = mongoose.model("Chat", chatSchema);

module.exports = Chat;
