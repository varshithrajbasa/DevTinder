const router = require("express").Router();
const {
    getConversations,
    getMessages,
    sendMessage,
    markAsRead,
} = require("../controllers/chat");

router.get("/conversations", getConversations);
router.get("/:targetUserId/messages", getMessages);
router.post("/:targetUserId/messages", sendMessage);
router.patch("/:targetUserId/read", markAsRead);

module.exports = router;
