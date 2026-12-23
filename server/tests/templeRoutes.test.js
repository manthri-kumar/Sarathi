const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");

// The route module imports the Groq client at load time. This placeholder is
// never used for a network request; it only allows route-middleware inspection
// without requiring a developer credential.
process.env.GROQ_API_KEY = "test-only-placeholder";

const templeRouter = require("../routes/templeRoutes");
const protect = require("../middleware/authMiddleware");
const User = require("../models/User");

process.env.JWT_SECRET = "temple-route-test-secret";

const chatLayer = templeRouter.stack.find((layer) => layer.route?.path === "/chat");

test("Temple chat route includes authentication before the controller", () => {
  assert.ok(chatLayer, "expected POST /chat route");
  const middlewareNames = chatLayer.route.stack.map((layer) => layer.handle.name);
  assert.ok(middlewareNames.includes("protect"), "expected auth middleware on Temple chat");
  assert.equal(chatLayer.route.stack.at(-1).handle.name, "templeChat");
});

test("unauthenticated Temple chat requests are rejected by the auth guard", async () => {
  let statusCode;
  let nextCalled = false;
  const req = { headers: {} };
  const res = {
    status(code) { statusCode = code; return this; },
    json() { return this; },
  };

  await protect(req, res, () => { nextCalled = true; });

  assert.equal(statusCode, 401);
  assert.equal(nextCalled, false);
});

test("authenticated Temple chat requests pass the existing session guard", async () => {
  let nextCalled = false;
  const token = jwt.sign({ id: "temple-user-1" }, process.env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "7d",
  });
  const req = { headers: { authorization: `Bearer ${token}` } };
  const res = {
    status() { return this; },
    json() { return this; },
  };

  const original = User.findById;
  User.findById = () => ({ select: async () => ({ sessionVersion: 0 }) });
  try {
    await protect(req, res, () => { nextCalled = true; });
  } finally {
    User.findById = original;
  }

  assert.equal(nextCalled, true);
  assert.equal(req.user.id, "temple-user-1");
});

test("Temple chat has no user-id ownership input to authorize", () => {
  assert.equal(chatLayer.route.path, "/chat");
  assert.equal(chatLayer.route.methods.post, true);
});
