"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { isNamedTempleQuery, matchesNamedTemple } = require("../services/templeSearchFilter");
const { buildTimeline } = require("../services/templeTimeline");

test("named temple search excludes similarly named temples in distant cities", () => {
  assert.equal(isNamedTempleQuery("Guruvayur Sree Krishna Temple"), true);
  assert.equal(matchesNamedTemple("Guruvayur Sree Krishna Temple", "Guruvayur Sree Krishna Temple"), true);
  assert.equal(matchesNamedTemple("Guruvayur Sree Krishna Temple", "Thiruvambady Sree Krishna Temple"), false);
  assert.equal(matchesNamedTemple("Guruvayur Sree Krishna Temple", "Uttara Guruvayurappan Temple, Delhi"), false);
  assert.equal(matchesNamedTemple("Vilwadrinatha Temple", "Thiruvilwamala Sree Vilwadrinatha Temple"), true);
  assert.equal(matchesNamedTemple("temples in Guruvayur", "Mammiyur Sri Mahadeva Temple"), true);
});

test("temple timeline excludes measurements and counts from dated history", () => {
  const timeline = buildTimeline([{ heading: "History", text: "The temple sits on a 100-foot hill. Parasurama built 108 temples. In 392 CE, the king gave land to the temple administration. The temple burned in 1827 and was rebuilt in 1883. 2015." }]);
  assert.deepEqual(timeline.map((event) => event.title), ["392 CE", "1827"]);
  assert.ok(timeline.every((event) => !/^(100|108|2015)$/.test(event.title)));
});
