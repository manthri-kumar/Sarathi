import { buildTripPayload } from "./tripPayload";

describe("buildTripPayload", () => {
  test("keeps source places and the optimized itinerary in the server save contract", () => {
    const places = [{ placeId: "p1", name: "Palace", city: "Mysuru" }];
    const itinerary = {
      days: [{ day: 1, stops: ["p1"] }],
      schedule: [{ day: 1, places: ["p1"] }],
      totalPlaces: 1,
    };

    expect(buildTripPayload({ itinerary, places, travellers: 2, startDate: "2026-12-12", endDate: "2026-12-14" })).toEqual({
      name: "Mysuru",
      destination: "Mysuru",
      places,
      travellers: 2,
      startDate: "2026-12-12",
      endDate: "2026-12-14",
      budget: null,
      itinerary,
    });
  });

  test("saves unoptimized drafts using the same canonical shape", () => {
    expect(buildTripPayload({ places: [{ name: "Palace" }], travellers: 1 })).toEqual({
      name: "My Trip",
      destination: null,
      places: [{ name: "Palace" }],
      travellers: 1,
      startDate: null,
      endDate: null,
      budget: null,
      itinerary: null,
    });
  });

  test("uses the searched destination when provider places omit a city", () => {
    expect(buildTripPayload({ destination: " Hampi ", places: [{ name: "Stone Chariot" }], budget: 15000 })).toMatchObject({
      name: "Hampi",
      destination: "Hampi",
      budget: 15000,
    });
  });
});
