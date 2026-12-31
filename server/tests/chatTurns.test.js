"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
delete process.env.GOOGLE_API_KEY;
delete process.env.GROQ_API_KEY;
const Session = require("../models/ChatSession");
const Ctx = require("../services/ContextService");
const router = require("../routes/chat");
const { chatRequestContext, chatStream } = require("../services/ChatRequestContext");
const { EventEmitter } = require("node:events");
const { beginTurn, finishTurn, publicHistory } = require("../services/ChatTurns");
const { restoreSession } = require("../services/ChatArchiveService");
const handler = router.stack.find(layer => layer.route?.path === "/").route.stack.at(-1).handle;

function scenario(t) {
  let stored = new Session({ userId: "owner", trip: {} }).toObject();
  t.mock.method(Session, "findOne", async () => {
    const session = Session.hydrate(structuredClone(stored));
    session.save = async () => { stored = session.toObject(); };
    return session;
  });
  const send = async (message, options = {}, onDelta) => {
    const req = { user: {id:"owner"}, body: {message, revision:stored.revision, requestId:randomUUID(), ...options},
      get: () => "application/x-ndjson" };
    const frames = [];
    const res = Object.assign(new EventEmitter(), {
      status(code) { this.code = code; return this; }, json(data) { return { ...data, code: this.code || 200 }; }, set() {},
      write(text) { const event = JSON.parse(text); frames.push(event); onDelta?.(event, this); },
      end(text) { return { frames, ...JSON.parse(text) }; },
    });
    return chatRequestContext(req, res, () => handler(req, res));
  };
  return { send, state: () => stored };
}

test("editing replaces one exchange, restores language and invalidates only downstream trip choices", async t => {
  const {send, state} = scenario(t);
  await send("Plan a seven-day trip from Kochi to Alappuzha for two people under ₹10,000");
  const budget = await send("बजट ₹६,००० कर दो");
  assert.equal(state().trip.budget, 6000);
  assert.match(budget.reply, /[\u0900-\u097f]/);
  await send("మూడు రోజులకు మార్చండి");
  assert.equal(state().trip.days, 3);
  assert.equal(state().language, "te");
  await send("switch to train");
  await send("SL");
  await send("budget");
  const dated = await send("2032-03-10");
  assert.equal(dated.summary.endDate, "2032-03-12");
  assert.equal(dated.summary.pricing.completeTotal, null);
  assert.equal(dated.summary.pricing.budgetStatus, "incomplete");
  const edited = await send("Make it ₹8,000", {replaceTurnId: budget.turnId});
  assert.equal(edited.code, 200);
  assert.equal(state().trip.budget, 8000);
  assert.equal(state().language, "en");
  assert.equal(state().trip.source, "Kochi");
  assert.equal(state().trip.destination, "Alappuzha");
  assert.equal(state().trip.days, 7);
  assert.equal(state().trip.travellers, 2);
  assert.ok(!state().trip.transport && !state().trip.startDate);
  assert.equal(state().transcript.length, 4);
  const prior = state().revision;
  assert.equal((await send("Hello", {replaceTurnId: budget.turnId})).code, 409);
  assert.equal((await send("Hello", {revision: prior - 1})).code, 409);
  assert.equal((await send("save my trip", {replaceTurnId: edited.turnId})).code, 409);
  assert.equal(state().revision, prior);
});

test("regeneration and idempotent retries never duplicate history or expose internal state", async t => {
  const {send,state} = scenario(t);
  let calls = 0;
  t.mock.method(Ctx,"askAIWithContext",async () => {
    calls++;
    chatStream()("A short ");
    chatStream()("walk.");
    return "A short walk.";
  });
  const original = "Suggest a relaxed outing";
  const first = await send(original);
  const replacement = {replaceTurnId:first.response.turnId, requestId:randomUUID(), revision:1};
  const result = await send(original, replacement);
  assert.equal(result.frames.map(f=>f.delta).join(""),result.response.reply);
  const retry = await send(original, replacement);
  assert.equal(retry.turnId, result.response.turnId);
  assert.equal(calls,2);
  assert.equal(state().transcript.length,2);
  assert.doesNotMatch(JSON.stringify(publicHistory(state().transcript)),/before|requestId/);
});

test("an interrupted or cancelled replacement keeps the previous answer and context", async t => {
  const {send,state} = scenario(t);
  const original = await send("Plan a trip");
  const before = state();
  t.mock.method(Ctx, "askAIWithContext", async () => {
    chatStream()("Partial response.");
    throw new Error("Interrupted");
  });
  const options = {replaceTurnId:original.turnId};
  const failed = await send("Suggest a relaxed outing", options);
  assert.equal(failed.status,503);
  assert.equal(state(),before);
  const cancelled = await send("Suggest a relaxed outing", options, (event, res) => {
    res.destroyed = true;
    res.emit("close");
  });
  assert.equal(cancelled,undefined);
  assert.equal(state(),before);
});

test("rehydration keeps editable cards and constraints, excluding expired offers and open status", () => {
  const session = { trip:{destination:"Hampi", budget:6000}, language:"te", history:[], transcript:[] };
  for (let i=0; i<104; i++) {
    const turn = beginTurn(session, {}, "Hello "+i);
    finishTurn(session,turn,{ type:"tripSummary", summary:{ to:"Hampi", pricing:{completeTotal:7200} },
      data:[{name:"Example", openNow:true}], followUps:[] },"Reviewed.");
  }
  const restored = {};
  restoreSession(restored,{ history:session.transcript, trip:session.trip, language:session.language });
  assert.equal(restored.history.length,12);
  assert.equal(restored.transcript.length,200);
  assert.equal(restored.language,"te");
  assert.doesNotMatch(JSON.stringify(restored.transcript),/completeTotal|openNow/);
  assert.equal(restored.transcript.at(-1).payload.summary.to,"Hampi");
  beginTurn(restored,{ revision:0, replaceTurnId:restored.transcript[0].turnId },"Hello again");
  assert.equal(restored.trip.budget,6000);
  assert.equal(restored.history.length,0);
});
