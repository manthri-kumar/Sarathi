const test = require("node:test");
const assert = require("node:assert/strict");
const { doResearch, planBudget, researchTemple, researchTrip } = require("../controllers/researchController");

const response = () => ({ statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });

test("research controller rejects missing or oversized questions before provider use", async () => {
  const res = response();
  await doResearch({ body: { question: "" } }, res);
  assert.equal(res.statusCode, 400);
  const oversized = response();
  await doResearch({ body: { question: "x".repeat(1_001) } }, oversized);
  assert.equal(oversized.statusCode, 400);
});

test("temple and trip research controllers validate required identifiers", async () => {
  const temple = response();
  await researchTemple({ body: { name: "" } }, temple);
  assert.equal(temple.statusCode, 400);
  const trip = response();
  await researchTrip({ body: { destination: "" } }, trip);
  assert.equal(trip.statusCode, 400);
});

test("budget planning controller excludes unsourced amounts from verified totals", () => {
  const res = response();
  planBudget({ body: { travellers: 2, expenses: [{ category: "food", amount: 100, quantity: 2 }] } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.budget.groupTotal, null);
  assert.equal(res.body.budget.remaining, null);
  assert.equal(res.body.manual.total,200);
  assert.equal(res.body.budget.perPersonTotal, null);
  assert.equal(res.body.budget.unavailableCount, 1);
});
