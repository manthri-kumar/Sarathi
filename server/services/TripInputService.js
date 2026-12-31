"use strict";

const parseDays = (input) => {
  const value = String(input || "").trim().toLowerCase();
  const words = { a: 1, one: 1, two: 2, three: 3, four: 4 };
  const match = value.match(/^(?:(\d+)|(a|one|two|three|four))\s*(days?|weeks?)?$/);
  if (!match) return null;
  const count = Number(match[1] || words[match[2]]);
  const days = count * (match[3]?.startsWith("week") ? 7 : 1);
  return days >= 1 && days <= 14 ? days : null;
};

// Plan dates are calendar days in India. Include the arrival day in the duration.
function tripDates(startDate, days, today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" })) {
  if (typeof startDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(startDate) || startDate < today ||
      !Number.isInteger(days) || days < 1 || days > 14) return null;
  const start = Date.parse(startDate + "T00:00:00Z");
  if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== startDate) return null;
  return { startDate, endDate: new Date(start + (days - 1) * 86400000).toISOString().slice(0, 10) };
}

const isBroadOrigin = (input) => /^(kerala|tamil nadu|karnataka|goa|maharashtra|rajasthan|india)$/i.test(String(input || "").trim());

const wantsDestinationHelp = (input) => /\b(no idea|don'?t know|dont know|don'?t have (?:an? )?idea|plan for me|you plan|suggest|recommend|choose for me|surprise me|all (?:the )?places|all of (?:the )?places|anywhere)\b/i.test(String(input || "")) || /^(nature|temples?|beaches?|mix|a mix)$/i.test(String(input || "").trim());
const wantsCheaperTrip = (input) => /\b(make (it|this|this trip|the trip) cheaper|cheaper (trip|plan|option|alternative)|reduce (the )?cost)\b/i.test(String(input || ""));
const suggestedDestination = (trip) => /^kochi$|^ernakulam$/i.test(trip.source || "") ? "Alappuzha" : null;

const destinationGuidance = (trip) => {
  const total = trip.budget;
  const people = trip.travellers || 1;
  const days = trip.days || 1;
  const scope = /kerala/i.test(`${trip.sourceRegion || ""} ${trip.source || ""}`) ? " within Kerala" : " close to your starting city";
  const context = `${people} traveller${people === 1 ? "" : "s"}, ${days} day${days === 1 ? "" : "s"}${total ? `, and ₹${total.toLocaleString("en-IN")} total` : ""}`;
  const daily = total ? Math.floor(total / people / days) : null;
  const budgetNote = daily != null
    ? ` Your spending ceiling is ₹${daily.toLocaleString("en-IN")} per person per day including transport and lodging. I need dated provider offers to check whether the trip fits.`
    : "";
  const localIdea = suggestedDestination(trip)
    ? " A first nearby idea is **Alappuzha** for a short backwater and beach visit; its current transport and stay prices still need checking."
    : "";
  return `I have your plan as **${context}**, starting from **${trip.source || "your city"}**. I can suggest a compact route${scope}; trying to cover every place would not fit the time or budget.${budgetNote}${localIdea}\n\nWould you like this shorter local option, or do you have a destination in mind? Name a destination and I'll check its route before the cost breakdown.`;
};

const budgetGuidance = (trip) => {
  const total = Number(trip.budget);
  if (!Number.isFinite(total) || total <= 0) return "You have not set a total budget yet. Name a destination so I can check for dated travel offers.";
  const people = Math.max(1, Number(trip.travellers) || 1);
  const days = Math.max(1, Number(trip.days) || 1);
  const perPersonDay = Math.floor(total / people / days);
  return `Your **₹${total.toLocaleString("en-IN")} total** for **${people} traveller${people === 1 ? "" : "s"}** over **${days} days** allows at most **₹${perPersonDay.toLocaleString("en-IN")} per person per day** for transport, lodging, food, activities, and local travel combined. This is a spending ceiling, not a quoted price. I need a destination and travel mode and travel dates to check available prices. For a tight budget, fewer overnight stays or local day trips may be more realistic.\n\n${destinationGuidance(trip)}`;
};

const hotelGuidance = (trip, pricing) => {
  const nights = Math.max(0, Number(trip.days || 0) - 1);
  if (!nights || trip.hotelType === "none") return "There is no overnight stay in this plan. You can change the dates or stay preference.";
  const stay = pricing?.selectedQuotes?.find((quote) => quote.category === "accommodation");
  const context = `${trip.destination} · ${nights} night${nights === 1 ? "" : "s"}`;
  if (!stay) return `${context}. I don’t have a verified room price. ${trip.startDate ? "Check dated availability with the property." : "Enter travel dates to check room offers."}`;
  return `${context}. ${stay.provider} · ${stay.classification} · ₹${stay.total.toLocaleString("en-IN")} total including taxes. Checked ${stay.retrievedAt}. Confirm the rate before booking.`;
};

module.exports = { parseDays, tripDates, isBroadOrigin, wantsDestinationHelp, wantsCheaperTrip, suggestedDestination, destinationGuidance, budgetGuidance, hotelGuidance };
