"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
process.env.GOOGLE_API_KEY = "synthetic-test-key";
const { getRecommendations } = require("../controllers/recommendationController");
const { discoverWithin150Km } = require("../services/nearbyDiscovery");
const counters = require("../models/RateLimitCounter");
test.beforeEach(ctx => {
  ctx.mock.method(counters, "findOneAndUpdate", async () => ({ count: 1 }));
});

const origin = { lat: 17.6868, lng: 83.2185 };
const response = () => ({ statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });
const place = (id, lat, lng) => ({ place_id: id, name: id, types: ["tourist_attraction"],
  geometry: { location: { lat, lng } }, rating: 4.5, user_ratings_total: 200 });

test("recommendations deduplicate provider IDs and enforce actual origin distance", async () => {
  const original = axios.get;
  let calls = 0;
  axios.get = async (_url, { params }) => {
    calls++;
    assert.equal(params.radius, 50000);
    assert.equal(params.type, "tourist_attraction");
    return { data: { status: "OK", results: [
      place("within", 18.7, 83.2), place("outside", 20, 83.2),
      place("agency", 17.7, 83.2),
    ].map(p => p.place_id === "agency" ? { ...p, types: ["tourist_attraction", "travel_agency"] } : p) } };
  };
  try {
    const res = response();
    await getRecommendations({ query: { lat: String(origin.lat), lng: String(origin.lng) } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(calls, 5);
    assert.deepEqual(res.body.recommendations.map(p => p.id), ["within"]);
    assert.equal(res.body.coverage.radiusKm, 150);
    assert.equal(res.body.coverage.failedQueries, 0);
  } finally { axios.get = original; }
});

test("partial provider failures are disclosed", async () => {
  const original = axios.get;
  let calls = 0;
  axios.get = async () => ({ data: ++calls === 2
    ? { status: "UNKNOWN_ERROR" } : { status: "OK", results: [place("Museum", 18.71, 83.2)] } });
  try {
    const res = response();
    await getRecommendations({ query: { lat: "17.69", lng: "83.22" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.coverage.failedQueries, 1);
  } finally { axios.get = original; }
});

test("initial cards arrive before expansion and overlapping requests share one budget", async () => {
  const original = axios.get;
  let calls = 0, reservations = 0, first;
  const initial = new Promise(resolve => { first = resolve; });
  let release;
  const expansion = new Promise(resolve => { release = resolve; });
  axios.get = async () => {
    calls++;
    if (calls > 1) await expansion;
    return { data: { status: "OK", results: [place("Museum", origin.lat, origin.lng)] } };
  };
  try {
    const authorize = async () => { reservations++; return true; };
    const a = discoverWithin150Km(origin, "fixture", { authorize, onProgress: first });
    const b = discoverWithin150Km(origin, "fixture", { authorize });
    assert.equal((await initial).places[0].name, "Museum");
    assert(calls <= 2);
    release();
    assert.deepEqual(await a, await b);
    assert.equal(calls, 5);
    assert.equal(reservations, 1);
  } finally { release(); axios.get = original; }
});

test("provider quota stops expansion and retains the first cards", async ctx => {
  let calls = 0;
  ctx.mock.method(axios, "get", async () => {
    if (++calls === 1) return { data: { status: "OK", results: [place("Museum", origin.lat, origin.lng)] } };
    const error = new Error("quota");
    error.response = { status: 429, headers: { "retry-after": "90" } };
    throw error;
  });
  const result = await discoverWithin150Km(origin, "fixture");
  assert.equal(calls, 2);
  assert.equal(result.places.length, 1);
  assert(result.retryAfter > 0);
  assert.equal((await discoverWithin150Km(origin, "fixture")).queryCount, 0);
  assert.equal(calls, 2);
});
