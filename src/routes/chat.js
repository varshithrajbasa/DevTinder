const router = require("express").Router();
const {
    getConversations,
    getMessages,
    sendMessage,
    markAsRead,
    sendTypingIndicator,
    updatePresence,
    getPusherConfig,
    authenticatePusherChannel,
} = require("../controllers/chat");

router.get("/conversations", getConversations);
router.get("/pusher/config", getPusherConfig);
router.post("/pusher/auth", authenticatePusherChannel);
router.post("/presence", updatePresence);
router.get("/:targetUserId/messages", getMessages);
router.post("/:targetUserId/messages", sendMessage);
router.patch("/:targetUserId/read", markAsRead);
router.post("/:targetUserId/typing", sendTypingIndicator);

module.exports = router;
