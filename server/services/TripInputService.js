"use strict";

const parseDays = (input) => {
  const value = String(input || "").trim().toLowerCase();
  const words = { a: 1, one: 1, two: 2, three: 3, four: 4 };
  const match = value.match(/^(?:(\d+)|(a|one|two|three|four))\s*(days?|weeks?)?$/);
  if (!match) return null;
  const count = Number(match[1] || words[match[2]]);
  const days = count * (match[3]?.startsWith("week") ? 7 : 1);
  return days >= 1 && days <= 30 ? days : null;
};

const isBroadOrigin = (input) => /^(kerala|tamil nadu|karnataka|goa|maharashtra|rajasthan|india)$/i.test(String(input || "").trim());

const wantsDestinationHelp = (input) => /\b(no idea|don'?t know|dont know|don'?t have (?:an? )?idea|plan for me|you plan|suggest|recommend|choose for me|surprise me|all (?:the )?places|all of (?:the )?places|anywhere)\b/i.test(String(input || "")) || /^(nature|temples?|beaches?|mix|a mix)$/i.test(String(input || "").trim());
const suggestedDestination = (trip) => /^kochi$|^ernakulam$/i.test(trip.source || "") ? "Alappuzha" : null;

const destinationGuidance = (trip) => {
  const total = trip.budget;
  const people = trip.travellers || 1;
  const days = trip.days || 1;
  const scope = /kerala/i.test(`${trip.sourceRegion || ""} ${trip.source || ""}`) ? " within Kerala" : " close to your starting city";
  const context = `${people} traveller${people === 1 ? "" : "s"}, ${days} day${days === 1 ? "" : "s"}${total ? `, and ₹${total.toLocaleString("en-IN")} total` : ""}`;
  const daily = total ? Math.floor(total / people / days) : null;
  const budgetNote = daily && daily < 500
    ? ` That is about ₹${daily.toLocaleString("en-IN")} per person per day before transport and lodging, so a seven-day paid stay may exceed your budget. Day trips or fewer days may fit better; I cannot quote current fares or room rates without checking providers.`
    : "";
  const localIdea = suggestedDestination(trip)
    ? " A first nearby idea is **Alappuzha** for a short backwater and beach visit; its current transport and stay prices still need checking."
    : "";
  return `I have your plan as **${context}**, starting from **${trip.source || "your city"}**. I can suggest a compact route${scope}; trying to cover every place would not fit the time or budget.${budgetNote}${localIdea}\n\nWould you like this shorter local option, or do you have a destination in mind? Name a destination and I'll check its route before the cost breakdown.`;
};

const budgetGuidance = (trip) => {
  const total = Number(trip.budget);
  if (!Number.isFinite(total) || total <= 0) return "You have not set a total budget yet. Name a destination so I can estimate transport, stay, food, local travel, and activities.";
  const people = Math.max(1, Number(trip.travellers) || 1);
  const days = Math.max(1, Number(trip.days) || 1);
  const perPersonDay = Math.floor(total / people / days);
  return `Your **₹${total.toLocaleString("en-IN")} total** for **${people} traveller${people === 1 ? "" : "s"}** over **${days} days** allows at most **₹${perPersonDay.toLocaleString("en-IN")} per person per day** for transport, lodging, food, activities, and local travel combined. This is a spending ceiling, not a quoted price. I need a destination and travel mode before I can give an itemized estimate. For a tight budget, fewer overnight stays or local day trips may be more realistic.\n\n${destinationGuidance(trip)}`;
};

module.exports = { parseDays, isBroadOrigin, wantsDestinationHelp, suggestedDestination, destinationGuidance, budgetGuidance };
