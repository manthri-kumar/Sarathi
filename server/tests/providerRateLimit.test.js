"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const RateLimitCounter = require("../models/RateLimitCounter");
const { providerRateLimit } = require("../middleware/providerRateLimit");
const itineraryRouter = require("../routes/itineraryRoutes");

test("provider-backed itinerary route authenticates before consuming quota", () => {
  const route = itineraryRouter.stack.find((layer) => layer.route?.path === "/optimize");
  assert.deepEqual(route.route.stack.map((layer) => layer.handle.name), ["protect", "", ""]);
});

test("provider request budget returns 429 after limit with retry information", async () => {
  const original = RateLimitCounter.findOneAndUpdate;
  let count = 0;
  RateLimitCounter.findOneAndUpdate = async () => ({ count: ++count });
  try {
    const middleware = providerRateLimit("fixture", 1);
    const req = { user: { id: "test-user" } };
    let statusCode = 200;
    const headers = {};
    const res = { set(key, value) { headers[key] = value; return this; }, status(code) { statusCode = code; return this; }, json(value) { this.body = value; return this; } };
    let passed = 0;
    await middleware(req, res, () => { passed++; });
    await middleware(req, res, () => { passed++; });
    assert.equal(passed, 1);
    assert.equal(statusCode, 429);
    assert.ok(Number(headers["Retry-After"]) > 0);
  } finally { RateLimitCounter.findOneAndUpdate = original; }
});
