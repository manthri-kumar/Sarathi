"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { selectPlaces, classifyPlace } = require("../services/discoveryClassification");

const origin = { lat: 17.6868, lng: 83.2185 };
const place = (id, types, lat = 17.7, lng = 83.2) => ({
  place_id: id, name: id, types, geometry: { location: { lat, lng } },
  rating: 4.5, user_ratings_total: 200,
});

test("default discovery excludes services and ambiguous entities even with a tourist label", () => {
  const results = selectPlaces([
    place("beach", ["beach", "tourist_attraction"]),
    place("travel agency", ["tourist_attraction", "travel_agency"]),
    place("college", ["point_of_interest", "university"]),
    place("road junction", ["point_of_interest", "intersection"]),
    place("restaurant", ["restaurant"]),
  ], "", origin);
  assert.deepEqual(results.map(({ place: p }) => p.place_id), ["beach"]);
});

test("category, distance and place ID are enforced", () => {
  const results = selectPlaces([
    place("temple", ["hindu_temple"]),
    place("temple", ["hindu_temple"]),
    place("distant", ["hindu_temple"], 18.6, 83.2),
    place("museum", ["museum"]),
  ], "temple", origin, 20, 50);
  assert.deepEqual(results.map(({ place: p }) => p.place_id), ["temple"]);
  assert.equal(classifyPlace(place("food", ["restaurant"]), "food", origin)?.place.place_id, "food");
});

test("widely reviewed landmarks can outrank small temples in general discovery", () => {
  const landmark = { ...place("Stone Chariot", ["tourist_attraction"]), rating: 4.8, user_ratings_total: 15518 };
  const temple = { ...place("Small temple", ["hindu_temple"]), rating: 4.8, user_ratings_total: 60 };
  assert.deepEqual(selectPlaces([temple, landmark], "", origin).map(({ place: p }) => p.place_id), ["Stone Chariot", "Small temple"]);
});

test("generic attraction tags do not override commercial names, category mismatch or invalid coordinates",()=>{
  for(const name of ["Beach Tours & Travels","Taxi Office","Market Road Junction","Temple Car Rentals","Autonagar Junction","Gayathri Vidya Parishad","NTR Water Fountain"]) {
    assert.equal(classifyPlace(place(name,["tourist_attraction"])),null);
  }
  assert.equal(classifyPlace(place("Museum",["tourist_attraction"]),"beach"),null);
  assert.equal(classifyPlace(place("Beach",["beach"],100)),null);
  assert(classifyPlace(place("RK Beach",["tourist_attraction"]),"beach"));
});
