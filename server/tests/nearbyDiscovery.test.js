"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
process.env.GOOGLE_API_KEY = "synthetic-test-key";
const { getRecommendations } = require("../controllers/recommendationController");
const { searchCenters, QUERY_RADIUS_M } = require("../services/nearbyDiscovery");
const { distanceKm } = require("../services/discoveryClassification");

const origin = { lat: 17.6868, lng: 83.2185 };
const response = () => ({ statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } });
const place = (id, lat, lng) => ({ place_id: id, name: id, types: ["tourist_attraction"],
  geometry: { location: { lat, lng } }, rating: 4.5, user_ratings_total: 200 });

test("provider-compliant circles cover the 150 km discovery disk", () => {
  const centers = searchCenters(origin);
  assert.equal(centers.length, 19);
  assert.equal(QUERY_RADIUS_M, 50000);
  for (let radius = 0; radius <= 150; radius += 2) for (let bearing = 0; bearing < 360; bearing += 2) {
    const angular = bearing * Math.PI / 180;
    const lat = origin.lat + radius * Math.cos(angular) / 111.2;
    const lng = origin.lng + radius * Math.sin(angular) / (111.2 * Math.cos(origin.lat * Math.PI / 180));
    assert(centers.some(center => distanceKm(center, { lat, lng }) <= 50), `uncovered ${radius} km at ${bearing} degrees`);
  }
});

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
    assert.equal(calls, 19);
    assert.deepEqual(res.body.recommendations.map(p => p.id), ["within"]);
    assert.equal(res.body.coverage.radiusKm, 150);
    assert.equal(res.body.coverage.failedQueries, 0);
  } finally { axios.get = original; }
});

test("partial provider failures are disclosed", async () => {
  const original = axios.get;
  let calls = 0;
  axios.get = async () => ({ data: ++calls === 1
    ? { status: "REQUEST_DENIED" } : { status: "OK", results: [place("Museum", 18.71, 83.2)] } });
  try {
    const res = response();
    await getRecommendations({ query: { lat: "17.69", lng: "83.22" } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.coverage.failedQueries, 1);
  } finally { axios.get = original; }
});

test("transient provider failures retry once and are not reported as empty results", async () => {
  const original = axios.get;
  let calls = 0;
  axios.get = async () => {
    calls++;
    if (calls === 1) { const error = new Error("upstream busy"); error.response = { status: 503 }; throw error; }
    return { data: { status: "ZERO_RESULTS", results: [] } };
  };
  try {
    const res = response();
    await getRecommendations({ query: { lat: String(origin.lat), lng: String(origin.lng) } }, res);
    assert.equal(res.statusCode, 200);
    assert.equal(calls, 20);
    assert.equal(res.body.coverage.failedQueries, 0);
    assert.deepEqual(res.body.recommendations, []);
  } finally { axios.get = original; }
});
