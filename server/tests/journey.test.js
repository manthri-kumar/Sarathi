const { test } = require("node:test");
const assert = require("node:assert/strict");
const { journeyState } = require("../services/journey");
const input = { revision: 0, visited: ["one","one"], memory: " diary ", complete: false, expenses: [{ label: "Lunch", paise: 12550, provider: "untrusted" }] };
test("only explicitly confirmed visits create a passport entry and a server timestamp", () => {
  const now = new Date("2026-05-12");
  const first = journeyState({ ...input, completedAt: now });
  assert.equal(first.completedAt, null);
  assert.deepEqual(first.visited, ["one"]);
  assert.deepEqual(first.expenses, [{label:"Lunch",paise:12550}]);
  const confirmed = journeyState({...input, complete:true},first,now);
  assert.equal(journeyState({...input, complete:true},confirmed).completedAt, now.toISOString());
  assert.equal(journeyState(input,confirmed).completedAt, null);
});
test("no partial paise, negative spend, arrays of objects or unbounded diaries", () => {
  for (const patch of [{expenses:[{label:"test",paise:1.2}]},{expenses:[{label:"test",paise:-50}]},{visited:[{}]},{memory:"x".repeat(1501)},{revision:"0"},{complete:"yes"}])
    assert.throws(()=>journeyState({...input,...patch}),RangeError);
});
