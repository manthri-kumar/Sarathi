"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
process.env.GROQ_API_KEY = process.env.GROQ_API_KEY || "synthetic-test-key";
const { detectIntent } = require("../services/ConversationService");

test("nearby parking and accommodation use provider-backed discovery intents", () => {
  assert.equal(detectIntent("parking nearby"), "nearby_parking");
  assert.equal(detectIntent("hotels near me"), "nearby_hotel");
});
