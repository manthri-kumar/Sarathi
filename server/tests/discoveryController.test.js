"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
process.env.GOOGLE_API_KEY = "synthetic-test-key";
const axios = require("axios");
const { getNearbyPlaces } = require("../controllers/placesController");
const { generateTrip } = require("../controllers/tripPlannerController");

const response = () => ({ statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });
const fixture = (id, types) => ({ place_id: id, name: id, types, geometry: { location: { lat: 17.7, lng: 83.2 } } });

test("Explore API keeps provider categories separate and does not invent photo or rating", async () => {
  const original = axios.get;
  axios.get = async (_url, options) => ({ data: { status: "OK", results: options.params.type === "tourist_attraction"
    ? [fixture("Beach", ["beach", "tourist_attraction"]), fixture("Agency", ["travel_agency", "tourist_attraction"])]
    : options.params.type === "restaurant" ? [fixture("Cafe", ["restaurant"])] : [fixture("Hotel", ["lodging"])] } });
  try {
    const res = response();
    await getNearbyPlaces({ query: { lat: "17.6868", lng: "83.2185" } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.places.map((p) => p.name), ["Beach"]);
    assert.deepEqual(res.body.restaurants.map((p) => p.name), ["Cafe"]);
    assert.deepEqual(res.body.hotels.map((p) => p.name), ["Hotel"]);
    assert.equal(res.body.places[0].image, null);
    assert.equal(res.body.places[0].rating, null);
  } finally { axios.get = original; }
});

test("trip estimate uses room nights, vehicle cost and explicit overage", async () => {
  const original = axios.get;
  axios.get = async () => ({ data: { status: "OK", results: [] } });
  try {
    const res = response();
    await generateTrip({ body: { destination: "Araku", days: 3, travellers: 4, budget: 1000, transport: "car", hotelType: "budget" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.budget.hotel, 4800);
    assert.equal(res.body.budget.transport, 5000);
    assert.equal(res.body.budget.activities, 3000);
    assert.equal(res.body.budget.parking, 300);
    assert.equal(res.body.budget.used, 19690);
    assert.equal(res.body.budget.remaining, -18690);
    assert.equal(res.body.budget.status, "exceeded");
    assert.equal(res.body.budget.priceType, "illustrative_estimate");
  } finally { axios.get = original; }
});
