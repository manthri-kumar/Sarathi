"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
process.env.GROQ_API_KEY = "offline-test";
const router = require("../routes/chat");
const ChatConversation = require("../models/ChatConversation");

const handlerFor = (path, method) => router.stack.find((item) => item.route?.path === path && item.route.methods[method])?.route.stack.at(-1).handle;
const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { return body; } });

test("conversation lookup scopes the database query to the authenticated owner", async (t) => {
  const id = "507f1f77bcf86cd799439011";
  let filter;
  t.mock.method(ChatConversation, "findOne", (query) => { filter = query; return { lean: async () => null }; });
  const res = response();
  const body = await handlerFor("/conversations/:id", "get")({ user: { id: "owner-a" }, params: { id } }, res);
  assert.deepEqual(filter, { _id: id, userId: "owner-a" });
  assert.equal(res.code, 404);
  assert.equal(body.error, "Conversation not found.");
});

test("conversation mutation rejects an invalid id before accessing storage", async () => {
  for (const method of ["patch", "delete", "post"]) {
    const path = method === "post" ? "/conversations/:id/resume" : "/conversations/:id";
    const res = response();
    const body = await handlerFor(path, method)({ user: { id: "owner-a" }, params: { id: "invalid" }, body: { title: "New" } }, res);
    assert.equal(res.code, 400);
    assert.equal(body.error, "Invalid conversation.");
  }
});
