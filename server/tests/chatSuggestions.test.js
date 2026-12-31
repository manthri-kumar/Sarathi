"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { makeSuggestions } = require("../services/ChatSuggestionService");

test("budget trip suggestions stay with budget actions even when the answer mentions a temple", () => {
  const suggestions = makeSuggestions({
    query: "Reduce the budget of our Kochi trip",
    session: { step: "summary", trip: { destination: "Alappuzha" }, activePlaceType: "temple", activePlace: "A temple" },
    response: { reply: "A temple visit can be part of this trip.", type: "tripSummary" },
  });
  assert.deepEqual(suggestions.map((item) => item.label), ["Find cheaper options", "Find stays", "Change travel mode"]);
  assert.ok(suggestions.every((item) => !/temple|festival|darshan/i.test(item.prompt)));
});

test("temple prompts name the active temple and generic chat has no filler chips", () => {
  const suggestions = makeSuggestions({
    query: "What about darshan?",
    session: { activePlace: "Guruvayur Temple", activePlaceType: "temple" },
    response: { reply: "Check the temple's official notice." },
  });
  assert.equal(suggestions.length, 3);
  assert.ok(suggestions.every((item) => item.prompt.includes("Guruvayur Temple")));
  assert.deepEqual(makeSuggestions({ query: "Hello", session: {}, response: { reply: "Hello" } }), []);
  assert.deepEqual(makeSuggestions({ query: "Hello", session: { step: "summary", trip: { destination: "Hampi" } }, response: { reply: "Hello" } }), []);
});

test("error and planner prompts do not show unrelated follow-ups", () => {
  assert.deepEqual(makeSuggestions({ query: "budget", session: { step: "dates", trip: { destination: "Hampi" } }, response: { reply: "Which dates?", plannerStep: "dates" } }), []);
  assert.deepEqual(makeSuggestions({ query: "budget", session: {}, response: { error: "Unavailable" } }), []);
});

test("a scoped temple question gets named follow-ups without booking claims", () => {
  const suggestions = makeSuggestions({ query: "Who built it?",
    session: { activePlace: "Meenakshi Amman Temple", activePlaceType: "temple" },
    response: { reply: "Historical information requires a source." } });
  assert.equal(suggestions.length, 3);
  assert.ok(suggestions.every((item) => item.prompt.includes("Meenakshi Amman Temple")));
  assert.ok(suggestions.every((item) => !/available ticket|₹/i.test(item.prompt)));
});
