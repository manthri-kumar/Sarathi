"use strict";

const { randomUUID } = require("node:crypto");
const { transportPreferences } = require("./BudgetService");

const stateKeys = [
  "step", "activeCity", "conversationCity", "activeTopic", "lastIntent",
  "activePlace", "activePlaceType", "activePlaceId", "activeTravelTopic",
  "lastGuideTopic", "lastNearbyIntent", "lastSearchRadius",
];

// Offers, booking links, transient availability and historical fare fields
// must never become fresh data on replay, refresh, or opening an archive.
const privateKeys = new Set(["pricing", "costs", "fare", "budgetData", "openNow", "bookingUrl", "price"]);
function snapshot(value) {
  return JSON.parse(JSON.stringify(value, (key, item) => privateKeys.has(key) ? undefined : item));
}

function stateOf(session) {
  const trip = session.trip || {};
  const state = {
    trip: { ...trip, transportDetails: transportPreferences(trip) },
    language: session.language || "en",
    lastNearbyResults: (session.lastNearbyResults || []).filter(p => p.placeId && p.name).slice(0, 10),
  };
  for (const key of stateKeys) state[key] = session[key] ?? null;
  return snapshot(state);
}

function restoreState(session, state) {
  for (const key of stateKeys) session[key] = state[key] ?? null;
  session.language = state.language || "en";
  session.trip = snapshot(state.trip || {});
  session.lastNearbyResults = snapshot(state.lastNearbyResults || []);
}

const entries = (s) => s.transcript?.length ? s.transcript : s.history || [];
const publicHistory = (items) => items.map(({ role, content, at, turnId, payload, feedback }) =>
  ({ role, content, at, turnId, payload, feedback }));

const fail = (status, message) => { throw Object.assign(new Error(message), { chatStatus: status }); };
function beginTurn(session, { requestId, revision, replaceTurnId }, message) {
  const transcript = entries(session);
  if (requestId != null && (typeof requestId !== "string" || !/^[\w-]{8,100}$/.test(requestId))) {
    fail(400, "Invalid request ID.");
  }
  if (requestId) {
    const index = transcript.findIndex(h => h.role === "user" && h.requestId === requestId);
    if (index >= 0) {
      const last = transcript[index + 1];
      if (index !== transcript.length - 2 || transcript[index].content !== message || last?.role !== "assistant") {
        fail(409, "This request has already been processed. Reopen the conversation.");
      }
      return { replay: { reply: last.content, ...last.payload, turnId: last.turnId, revision: session.revision } };
    }
  }
  if (revision != null && revision !== (session.revision || 0)) fail(409, "Conversation changed. Reopen it and try again.");
  if (replaceTurnId != null) {
    const index = transcript.findIndex(h => h.role === "user" && h.turnId === replaceTurnId);
    if (revision == null || typeof replaceTurnId !== "string" || index < 0 || !transcript[index].before) {
      fail(409, "This message can no longer be edited. Reopen the conversation.");
    }
    // Work on the request's private document. Mongo sees one versioned write
    // only after the entire alternative reply passes validation.
    restoreState(session, transcript[index].before);
    session.transcript = transcript.slice(0, index);
    session.history = session.transcript.slice(-12).map(({role, content, at}) => ({role, content, at}));
  }
  return { previous: [...entries(session)], before: stateOf(session), turnId: randomUUID(), requestId, message };
}

function finishTurn(session, turn, body, text) {
  const { before, turnId, requestId, message } = turn;
  const at = new Date();
  const payload = snapshot({
    type: body.type, summary: body.summary, data: body.data, meta: body.meta,
    placeType: body.placeType, reprompt: body.reprompt, rangeLabel: body.rangeLabel,
    route: body.route, feasibilityNote: body.feasibilityNote, unscheduled: body.unscheduled,
    plannerStep: body.plannerStep, followUps: body.followUps, research: body.research,
    trips: body.trips, tripId: body.tripId,
  });
  // Never replay an earlier quote as current in free text either.
  const content = body.quotedText ? "Earlier room quote expired. Refresh quotes to check current prices." : text;
  const pair = [
    { role: "user", content: message, at, turnId, requestId, before },
    { role: "assistant", content, at, turnId, payload },
  ];
  session.history = [...(session.history || []), ...pair.map(({role, content, at}) => ({role, content, at}))].slice(-12);
  session.transcript = [...turn.previous, ...pair].slice(-200);
  return turnId;
}

module.exports = { beginTurn, finishTurn, entries, stateOf, restoreState, publicHistory, fail };
