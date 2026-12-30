import { applyTripAlternative } from "./tripPlannerForm";

test("shorter trip alternative keeps dates and day count aligned", () => {
  const form = { origin: "Kochi", destination: "Alappuzha", startDate: "2027-01-10", endDate: "2027-01-12", days: "3", travellers: "2" };
  expect(applyTripAlternative(form, { days: 2 })).toEqual({ ...form, days: 2, endDate: "2027-01-11" });
  expect(form.endDate).toBe("2027-01-12");
});
