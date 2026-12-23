import { getProfileCounts } from "./profileCounts";

describe("getProfileCounts", () => {
  test("reads the wrapped trip response and raw saved-trip response", () => {
    expect(getProfileCounts({ trips: [{ _id: "t1" }, { _id: "t2" }] }, [{ _id: "s1" }])).toEqual({ trips: 2, saved: 1 });
  });

  test("handles empty or malformed responses without crashing", () => {
    expect(getProfileCounts({ trips: null }, null)).toEqual({ trips: 0, saved: 0 });
  });
});
