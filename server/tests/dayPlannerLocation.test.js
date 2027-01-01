const test=require("node:test");
const assert=require("node:assert/strict");
const places=require("../services/PlacesService");

test("day planner reports unavailable city geocoding without inventing nearby stops", async t => {
  t.mock.method(places,"geocodeCity",async city => {
    assert.equal(city,"Hampi");
    return null;
  });
  const {generateDayPlan}=require("../controllers/dayPlannerController");
  let code=200,body;
  const res={status(value){code=value;return this;},json(value){body=value;return this;}};
  await generateDayPlan({body:{city:"Hampi",interest:"temple"}},res);
  assert.equal(code,503);
  assert.match(body.message,/could not verify/i);
});
