const test = require("node:test");
const assert = require("node:assert/strict");
const RateLimitCounter = require("../models/RateLimitCounter");
const { recoveryRateLimit } = require("../middleware/recoveryRateLimit");

test("login rate limit blocks excess attempts without exposing whether an email exists", async () => {
  const original = RateLimitCounter.findOneAndUpdate;
  RateLimitCounter.findOneAndUpdate = async () => ({ count: 6 });
  let statusCode;
  let body;
  let retryAfter;
  let nextCalled = false;
  const res = {
    set(name, value) { if (name === "Retry-After") retryAfter = value; return this; },
    status(code) { statusCode = code; return this; },
    json(value) { body = value; return this; },
  };

  try {
    await recoveryRateLimit("login")(
      { body: { email: "person@example.com" }, ip: "203.0.113.20" },
      res,
      () => { nextCalled = true; },
    );
  } finally {
    RateLimitCounter.findOneAndUpdate = original;
  }

  assert.equal(statusCode, 429);
  assert.equal(body.message, "Too many login attempts. Please try again later.");
  assert.ok(retryAfter);
  assert.equal(nextCalled, false);
});
