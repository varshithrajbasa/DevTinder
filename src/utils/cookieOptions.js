const DEFAULT_EXPIRY_MS = 8 * 60 * 60 * 1000;

const UNIT_MS = {
    ms: 1,
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    w: 7 * 24 * 60 * 60 * 1000,
    y: 365.25 * 24 * 60 * 60 * 1000,
};

const parseExpiryToMs = (value, fallbackMs = DEFAULT_EXPIRY_MS) => {
    if (value === undefined || value === null || value === "") {
        return fallbackMs;
    }
    if (typeof value === "number" && Number.isFinite(value) && value > 0) {
        return value * 1000;
    }
    const str = String(value).trim();
    if (/^\d+$/.test(str)) {
        return Number(str);
    }
    const match = str.match(/^(\d+(?:\.\d+)?)\s*(ms|s|m|h|d|w|y)$/i);
    if (!match) {
        return fallbackMs;
    }
    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    return Math.round(amount * UNIT_MS[unit]);
};

const isHttpsRequest = (req) =>
    Boolean(
        req?.secure || req?.headers?.["x-forwarded-proto"] === "https",
    );

const getAuthCookieOptions = (req, { includeMaxAge = true } = {}) => {
    const isHttps = isHttpsRequest(req);
    const options = {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? "none" : "lax",
    };
    if (isHttps) {
        options.partitioned = true;
    }
    if (includeMaxAge) {
        options.maxAge = parseExpiryToMs(process.env.JWT_EXPIRY);
    }
    return options;
};

module.exports = { getAuthCookieOptions, parseExpiryToMs };
