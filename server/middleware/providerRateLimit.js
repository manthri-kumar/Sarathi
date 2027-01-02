"use strict";

const crypto = require("crypto");
const RateLimitCounter = require("../models/RateLimitCounter");

const WINDOW_MS = 15 * 60 * 1000;
const hash = (value) => crypto.createHash("sha256").update(String(value || "unknown")).digest("hex");

const reserveProviderRequest = async (req, scope, limit, options = {}) => {
  const now = Date.now();
  const windowMs = options.windowMs || WINDOW_MS;
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const identity = options.global ? "global" : req.user?.id || req.ip || req.socket?.remoteAddress || "unknown";
  const key = `provider:${scope}:window:${windowStart.toISOString()}:principal:${hash(identity)}`;
    const row = await RateLimitCounter.findOneAndUpdate(
      { key, windowStart },
      { $inc: { count: 1 }, $setOnInsert: { key, windowStart, expiresAt: new Date(windowStart.getTime() + windowMs + 60_000) } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
    return row.count > limit ? Math.ceil((windowStart.getTime() + windowMs - now) / 1000) : 0;
};

const providerRateLimit = (scope, limit = 10, options = {}) => async (req, res, next) => {
  try {
    const retryAfter = await reserveProviderRequest(req, scope, limit, options);
    if (retryAfter) {
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({ error: "Request limit reached. Please try again later." });
    }
    return next();
  } catch (error) {
    console.error("Provider request budget store unavailable:", error.message);
    return res.status(503).json({ error: "Travel service is temporarily unavailable." });
  }
};

module.exports = { providerRateLimit, reserveProviderRequest };
