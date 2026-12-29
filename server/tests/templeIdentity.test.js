"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveTempleIdentity } = require("../services/research/templeIdentity");

test("temple identity uses provider Place ID data instead of caller-supplied name", async () => {
  const identity = await resolveTempleIdentity("ChIJ12345678", { key: "fixture", get: async (_url, options) => {
    assert.equal(options.params.place_id, "ChIJ12345678");
    return { data: { status: "OK", result: { place_id: "ChIJ12345678", name: "Trishakti Temple",
      formatted_address: "Visakhapatnam, Andhra Pradesh", types: ["hindu_temple"],
      geometry: { location: { lat: 17.7, lng: 83.2 } } } } };
  } });
  assert.equal(identity.name, "Trishakti Temple");
  assert.equal(identity.lat, 17.7);
});

test("temple identity rejects a non-temple place", async () => {
  await assert.rejects(() => resolveTempleIdentity("ChIJ12345678", { key: "fixture", get: async () => ({
    data: { status: "OK", result: { name: "Travel Office", types: ["travel_agency"] } },
  }) }), /not classified/);
});
