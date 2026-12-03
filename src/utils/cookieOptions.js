const EIGHT_HOURS_MS = 8 * 60 * 60 * 1000;

const isHttpsRequest = (req) =>
    Boolean(
        req?.secure ||
            req?.headers?.["x-forwarded-proto"] === "https" ||
            process.env.VERCEL,
    );

const getAuthCookieOptions = (req, { includeMaxAge = true } = {}) => {
    const isHttps = isHttpsRequest(req);
    const options = {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? "none" : "lax",
    };
    if (includeMaxAge) {
        options.maxAge = EIGHT_HOURS_MS;
    }
    return options;
};

module.exports = { getAuthCookieOptions };
