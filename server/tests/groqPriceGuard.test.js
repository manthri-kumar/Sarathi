"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
process.env.GROQ_API_KEY ||= "test-only-placeholder";
const { sanitizeGuideReply } = require("../services/ConversationService");

test("removes model-generated monetary claims while keeping place advice", () => {
  const output = sanitizeGuideReply("Visit Fort Kochi early.\nA room costs ₹1,200 nightly.\nBus fare is 300 rupees.");
  assert.match(output, /Fort Kochi/);
  assert.doesNotMatch(output, /₹1,200|300 rupees/);
  assert.match(output, /prices are unavailable/i);
});
