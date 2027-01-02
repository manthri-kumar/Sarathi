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

test("undated trip planning does not assume room, vehicle, activity or parking costs", async () => {
  const original = axios.get;
  axios.get = async () => ({ data: { status: "OK", results: [] } });
  try {
    const res = response();
    await generateTrip({ body: { destination: "Araku", days: 3, travellers: 4, budget: 1000, transport: "car", hotelType: "budget" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.budget.total, 1000);
    for (const category of ["hotel", "transport", "activities", "parking"]) {
      assert.equal(res.body.budget[category], undefined);
    }
    assert.deepEqual(res.body.pricing.selectedQuotes, []);
    assert.deepEqual(res.body.pricing.missing, ["transport", "accommodation", "food", "activities", "localTransport"]);
    assert.equal(res.body.budget.used, null);
    assert.equal(res.body.budget.remaining, null);
    assert.equal(res.body.budget.status, "incomplete");
    assert.equal(res.body.budget.priceType, "unavailable");
  } finally { axios.get = original; }
});

test("category lookup requests one provider type and rejects distant, commercial and duplicate matches", async () => {
  const original = axios.get;
  const calls = [];
  const beach = fixture("Beach", ["beach", "tourist_attraction"]);
  const cafe = fixture("Cafe", ["cafe"]);
  const hotel = fixture("Lodge", ["lodging"]);
  const mall = fixture("Mall", ["shopping_mall", "tourist_attraction", "restaurant"]);
  axios.get = async (url, { params }) => {
    calls.push(params.type || "geocode");
    if (url.includes("/geocode/")) return { data: { status: "OK", results: [{ geometry: { location: { lat: 17.7, lng: 83.2 } } }] } };
    return { data: { status: "OK", next_page_token: "more", results: [
      beach, beach, cafe, hotel, mall, fixture("Agency", ["tourist_attraction", "travel_agency"]),
      { ...fixture("Far hotel", ["lodging"]), geometry: { location: { lat: 20, lng: 83.2 } } },
    ] } };
  };
  try {
    for (const [category, expected] of [["places", "Beach"], ["restaurants", "Cafe"], ["hotels", "Lodge"]]) {
      const res = response();
      await getNearbyPlaces({ query: { category, city: "Vizag" } }, res);
      assert.deepEqual(res.body.results.map(place => place.name), [expected]);
      assert.equal(res.body.partial, true);
    }
    assert.deepEqual(calls, ["geocode", "tourist_attraction", "geocode", "restaurant", "geocode", "lodging"]);
    const invalid = response();
    await getNearbyPlaces({ query: { category: "food", lat: "17.7", lng: "83.2" } }, invalid);
    assert.equal(invalid.statusCode, 400);
  } finally { axios.get = original; }
});
