const test = require("node:test");
const assert = require("node:assert/strict");

const Otp = require("../models/Otp");
const PasswordResetToken = require("../models/PasswordResetToken");
const RateLimitCounter = require("../models/RateLimitCounter");
const { buildKey } = require("../middleware/recoveryRateLimit");

test("OTP records persist an attempt counter with a safe default", () => {
  const attempts = Otp.schema.path("attempts");
  assert.equal(attempts.options.default, 0);
  assert.equal(attempts.options.min, 0);
  assert.equal(Otp.schema.path("otpHash").options.select, false);
});

test("password reset records require a unique identifier and expire automatically", () => {
  assert.equal(PasswordResetToken.schema.path("jti").options.required, true);
  assert.equal(PasswordResetToken.schema.path("purpose").enumValues[0], "password-reset");
  assert.ok(PasswordResetToken.schema.indexes().some(([fields, options]) => fields.expiresAt === 1 && options.expireAfterSeconds === 0));
  assert.ok(PasswordResetToken.schema.indexes().some(([fields, options]) => fields.jti === 1 && options.unique === true));
});

test("recovery rate-limit counters are keyed uniquely and expire", () => {
  assert.equal(RateLimitCounter.schema.path("key").options.unique, true);
  assert.ok(RateLimitCounter.schema.indexes().some(([fields, options]) => fields.expiresAt === 1 && options.expireAfterSeconds === 0));
});

test("recovery counter identity includes a time-window component", () => {
  const first = buildKey({ scope: "send", windowStart: "2026-12-08T12:00:00.000Z", ip: "203.0.113.10", email: "user@example.com" });
  const second = buildKey({ scope: "send", windowStart: "2026-12-08T12:15:00.000Z", ip: "203.0.113.10", email: "user@example.com" });
  assert.notEqual(first, second);
  assert.equal(first.startsWith("recovery:send:window:2026-12-08T12:00:00.000Z"), true);
});
