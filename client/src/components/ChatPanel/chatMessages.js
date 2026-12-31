import { API_URL } from "../../config";
import { ChatError, newId } from "./chatTransport";

const asText = value => typeof value === "string" ? value.trim() : "";
const display = value => Number.isFinite(value) ? value : asText(value);
const asList = value => Array.isArray(value) ? value : [];
export const httpsUrl = value => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
};

const place = (item) => {
  if (!asText(item?.name)) return null;
  const { name, placeId, image, lat, lng, rating, reviewsCount, distanceKm, bestTime } = item;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return {
    name: name.trim(), placeId: asText(placeId), lat, lng,
    image: asText(image).startsWith(API_URL + "/api/places/photo?") ? image : null,
    rating: Number.isFinite(rating) && rating > 0 && rating <= 5 ? rating : null,
    reviewsCount: Number.isInteger(reviewsCount) && reviewsCount >= 0 ? reviewsCount : null,
    distanceKm: Number.isFinite(distanceKm) && distanceKm >= 0 ? distanceKm : null,
    bestTime: asText(bestTime),
  };
};

const validFollowUps = items => {
  const unique = new Map();
  for (const item of asList(items)) {
    const label = asText(item?.label);
    const prompt = asText(item?.prompt);
    if (label && label.length <= 60 && prompt && prompt.length <= 200) {
      unique.set(prompt.toLowerCase(), { label, prompt });
    }
  }
  return [...unique.values()].slice(0, 4);
};

export function assistantMessage(body, historical = false) {
  const message = {
    id: newId(), sender: "bot", text: asText(body?.reply), turnId: asText(body?.turnId),
    followUps: validFollowUps(body?.followUps),
    sources: asList(body?.research?.sources).filter(item => httpsUrl(item?.url))
      .slice(0, 4).map(({ url, title }) => ({ url, title: asText(title) || url })),
    saved: Boolean(body?.tripId),
  };
  if (body?.type === "places") {
    const deduped = new Map();
    for (const item of asList(body.data).map(place).filter(Boolean)) {
      deduped.set(item.placeId || [item.name, item.lat, item.lng].join("|"), item);
    }
    const data = [...deduped.values()].slice(0, 12);
    if (!data.length) {
      message.text ||= "I couldn't verify any matching places. Try another location.";
      message.followUps = [];
    } else {
      Object.assign(message, { type: "places", data, placeType: asText(body.placeType), reprompt: asText(body.reprompt) });
    }
  } else if (body?.type === "savedTrips") {
    message.type = body.type;
    message.trips = asList(body.trips).filter(item => asText(item?.id) && asText(item.name || item.destination))
      .map(item => ({ id: item.id, name: asText(item.name || item.destination), travellers: display(item.travellers) }));
  } else if (body?.type === "tripSummary" && asText(body.summary?.to)) {
    message.type = body.type;
    message.summary = {};
    for (const field of ["from", "to", "travellers", "days", "hotelType", "startDate", "endDate",
      "transport", "distanceKm", "travelTime", "budget"]) {
      message.summary[field] = display(body.summary[field]);
    }
    if (!historical) message.pricing = body.summary.pricing;
  } else if (body?.type === "itinerary") {
    message.type = body.type;
    message.data = asList(body.data).filter(day => Number.isInteger(day?.day)).map(day => ({
      day: day.day, date: asText(day.date),
      schedule: asList(day.schedule).map(item => ({
        place: place(item?.place), time: asText(item?.time), bestTime: asText(item?.bestTime),
        visitDuration: display(item?.visitDuration),
      })).filter(item => item.place),
    }));
    if (!historical) message.pricing = body.pricing;
    message.feasibilityNote = asText(body.feasibilityNote);
    message.unscheduled = asList(body.unscheduled).map(item => asText(item?.place?.name)).filter(Boolean);
    const route = body.route;
    if (route && display(route.distanceKm)) message.route = {
      from: asText(route.from), to: asText(route.to), duration: display(route.duration), distanceKm: display(route.distanceKm),
    };
  } else if (body?.type === "budgetExceeded") {
    message.text = "Current booking quotes are unavailable. Sarathi cannot confirm whether this trip fits your budget.";
  }
  if (!message.type && !message.text) throw new ChatError("No usable reply arrived. Please retry.");
  return message;
}

export function hydrate(history) {
  return asList(history).filter(entry => ["assistant", "user"].includes(entry?.role) && asText(entry.content))
    .map(entry => {
      const turnId = asText(entry.turnId);
      if (entry.role === "user") return { id: newId(), sender: "user", text: entry.content, turnId };
      const message = assistantMessage({
        ...entry.payload, turnId,
        reply: entry.payload?.reply || (entry.payload?.type ? "" : entry.content),
        followUps: entry.payload?.followUps || entry.followUps,
      }, true);
      return { ...message, feedback: entry.feedback };
    });
}
