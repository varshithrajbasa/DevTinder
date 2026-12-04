const Pusher = require("pusher");

const MAX_CHANNELS_PER_TRIGGER = 100;
let cachedPusherClient = null;
let cachedConfigKey = null;

const getPusherEnv = () => ({
    appId: process.env.PUSHER_APP_ID,
    key: process.env.PUSHER_KEY,
    secret: process.env.PUSHER_SECRET,
    cluster: process.env.PUSHER_CLUSTER,
});

const isPusherConfigured = () => {
    const { appId, key, secret, cluster } = getPusherEnv();
    return Boolean(appId && key && secret && cluster);
};

const getPusherClient = () => {
    if (!isPusherConfigured()) {
        return null;
    }

    const { appId, key, secret, cluster } = getPusherEnv();
    const configKey = `${appId}:${key}:${cluster}`;

    if (!cachedPusherClient || cachedConfigKey !== configKey) {
        cachedPusherClient = new Pusher({
            appId,
            key,
            secret,
            cluster,
            useTLS: true,
        });
        cachedConfigKey = configKey;
    }

    return cachedPusherClient;
};

const getPublicPusherConfig = () => {
    const { key, cluster } = getPusherEnv();
    return {
        enabled: isPusherConfigured(),
        key: key || null,
        cluster: cluster || null,
    };
};

const triggerPusherEvent = async (channels, eventName, data) => {
    const pusher = getPusherClient();
    if (!pusher) return false;

    const channelList = Array.isArray(channels) ? channels : [channels];
    const uniqueChannels = [...new Set(channelList.filter(Boolean))];
    if (uniqueChannels.length === 0) return false;

    try {
        for (let i = 0; i < uniqueChannels.length; i += MAX_CHANNELS_PER_TRIGGER) {
            const batch = uniqueChannels.slice(i, i + MAX_CHANNELS_PER_TRIGGER);
            await pusher.trigger(batch, eventName, data);
        }
        return true;
    } catch (error) {
        console.error("[Pusher] Failed to trigger event:", {
            eventName,
            message: error.message,
        });
        return false;
    }
};

const authorizePusherChannel = (socketId, channelName, presenceData) => {
    const pusher = getPusherClient();
    if (!pusher) {
        return null;
    }
    return presenceData
        ? pusher.authorizeChannel(socketId, channelName, presenceData)
        : pusher.authorizeChannel(socketId, channelName);
};

const verifyPusherWebhook = ({ rawBody, headers }) => {
    const pusher = getPusherClient();
    if (!pusher) {
        return null;
    }
    const webhook = pusher.webhook({ rawBody, headers });
    if (!webhook.isValid()) {
        return null;
    }
    return webhook.getData();
};

module.exports = {
    isPusherConfigured,
    getPusherClient,
    getPublicPusherConfig,
    triggerPusherEvent,
    authorizePusherChannel,
    verifyPusherWebhook,
};
