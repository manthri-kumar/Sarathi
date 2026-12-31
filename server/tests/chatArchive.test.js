"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
process.env.GROQ_API_KEY = "offline-test";
const ChatConversation = require("../models/ChatConversation");
const { archiveSession, restoreSession, titleFromHistory } = require("../services/ChatArchiveService");
const { clearHistory } = require("../services/ContextService");
const ChatSession = require("../models/ChatSession");

test("archive preserves a user's thread and restoration clears stale nearby context", async (t) => {
  let record;
  t.mock.method(ChatConversation, "create", async (data) => { record = data; return data; });
  const session = { userId: "owner-a", step: "summary", trip: { source: "Kochi", destination: "Alappuzha", budget: 6000 },
    history: [{ role: "user", content: "Plan a trip to Alappuzha", at: new Date() }, { role: "assistant", content: "Which dates?", at: new Date() }],
    activePlace: "Old place", lastNearbyResults: [{ name: "Old place" }] };
  await archiveSession(session);
  assert.equal(record.userId, "owner-a");
  assert.equal(record.title, "Plan a trip to Alappuzha");
  assert.equal(record.snapshot.trip.budget, 6000);
  restoreSession(session, record.snapshot);
  assert.equal(session.trip.destination, "Alappuzha");
  assert.deepEqual(session.lastNearbyResults, []);
  assert.equal(session.history[0].content, "Plan a trip to Alappuzha");
  assert.equal(session.transcript[0].content, "Plan a trip to Alappuzha");
});

test("empty threads are not archived and title length is bounded", async () => {
  assert.equal(await archiveSession({ userId: "owner-b", history: [] }), null);
  assert.equal(titleFromHistory([{ role: "user", content: "a".repeat(100) }]).length, 80);
});

test("new conversation clears the former topic and destination context", () => {
  const session = { history: [{ role: "user", content: "Alappuzha" }],
    conversationCity: "Alappuzha", activeCity: "Alappuzha", currentLocationCity: "Kochi" };
  clearHistory(session);
  assert.deepEqual(session.history, []);
  assert.deepEqual(session.transcript, []);
  assert.equal(session.conversationCity, null);
  assert.equal(session.activeCity, null);
  assert.equal(session.currentLocationCity, "Kochi");
});

test("session writes reject stale concurrent document versions", () => {
  assert.equal(ChatSession.schema.options.optimisticConcurrency, true);
});
