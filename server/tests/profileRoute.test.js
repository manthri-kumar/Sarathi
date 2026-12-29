"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const User = require("../models/User");
const router = require("../routes/authRoutes");

const profilePut = router.stack.find((layer) => layer.route?.path === "/profile" && layer.route.methods.put).route.stack.at(-1).handle;

const response = () => ({ code: 200, body: null, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });

test("profile update changes only the authenticated user's display name", async () => {
  const old = User.findByIdAndUpdate;
  let captured;
  User.findByIdAndUpdate = (id, update) => {
    captured = { id, update };
    return { select: async () => ({ _id: id, username: update.$set.username, email: "owner@example.org" }) };
  };
  try {
    const res = response();
    await profilePut({ user: { id: "owner-id" }, body: { username: " New Name ", email: "attacker@example.org" } }, res);
    assert.equal(res.code, 200);
    assert.deepEqual(captured, { id: "owner-id", update: { $set: { username: "New Name" } } });
    assert.equal(res.body.user.email, "owner@example.org");
  } finally { User.findByIdAndUpdate = old; }
});

test("profile update rejects invalid names before database work", async () => {
  const res = response();
  await profilePut({ user: { id: "owner-id" }, body: { username: "x" } }, res);
  assert.equal(res.code, 400);
});
