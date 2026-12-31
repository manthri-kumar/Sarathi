"use strict";

const { languageFor, choose } = require("./ChatLanguageService");

// Suggestions describe actions the current conversation can actually handle.
// A reply may mention a temple as one stop on a budget trip; its wording must
// never change the active intent by itself.
const clean = (value) => typeof value === "string" ? value.trim().slice(0, 120) : "";

const makeSuggestions = ({ query, session, response }) => {
  if (!response || typeof response !== "object" || response.error || response.plannerStep) return [];
  const raw = clean(query).toLowerCase();
  const trip = session?.trip || {};
  const destination = clean(trip.destination);
  const place = clean(session?.activePlace);
  const inTrip = Boolean(destination && session?.step);
  const budgetTopic = /\b(budget|cheaper|afford|costs?|prices?|fares?|expenses?)\b|बजट|कीमत|खर्च|किराया|బడ్జెట్|ధర|ఖర్చు/.test(raw)
    || response.type === "tripSummary" || response.type === "budgetShort";
  const otherTopic = /\b(?:food|hotels?|stays?|restaurants?|itinerary|transport|buses?|trains?|flights?|weather|routes?)\b|होटल|खाना|రైలు|హోటల్|ఆహారం/.test(raw);
  const templeTopic = !budgetTopic && session?.activePlaceType === "temple"
    && (/\b(temple|mandir|darshan|deity|shrine)\b|मंदिर|दर्शन|ఆలయ|దర్శన|గుడి/.test(raw)
      || (!otherTopic && /\b(timings?|history|festivals?|built|story|reach)\b|इतिहास|समय|చరిత్ర|సమయం/.test(raw)));
  const lang = languageFor(query || "", session?.language);
  const local = (...values) => choose(lang, ...values);
  const previous = new Set((session?.history || []).slice(-10)
    .filter(entry => entry.role === "user").map(entry => clean(entry.content).toLowerCase()));
  previous.add(raw);
  const options = [];
  const add = (label, prompt) => {
    if (!label || !prompt || prompt.length > 200 || label.length > 60 || previous.has(prompt.toLowerCase()) ||
        options.some((item) => item.prompt.toLowerCase() === prompt.toLowerCase())) return;
    options.push({ label, prompt });
  };

  if (templeTopic && place) {
    add(local("Temple history", "मंदिर का इतिहास", "ఆలయ చరిత్ర"), local(
      "What is the documented history of " + place + "?", place + " का इतिहास क्या है?", place + " చరిత్ర ఏమిటి?"));
    add(local("Current timings", "दर्शन का समय", "దర్శన సమయం"), local(
      "Can you verify the current opening hours of " + place + "?", place + " में दर्शन के समय की पुष्टि करें।", place + " దర్శన సమయాలు ధృవీకరించండి."));
    add(local("Nearby food", "आसपास भोजन", "దగ్గరలో భోజనం"), "Find restaurants near " + place);
  } else if (budgetTopic && inTrip) {
    if (!/cheaper|कम करो|తగ్గించండి/.test(raw)) {
      add(local("Find cheaper options", "खर्च घटाएँ", "ఖర్చు తగ్గించండి"), local("Make this trip cheaper", "खर्च कम करो", "ఖర్చు తగ్గించండి"));
    }
    if (trip.hotelType !== "none" && trip.days !== 1) {
      add(local("Find stays", "होटल खोजें", "హోటళ్లు వెతకండి"), local("Find hotels near my destination", "मंज़िल पर होटल खोजें", "గమ్యస్థానంలో హోటళ్లు వెతకండి"));
    }
    add(local("Change travel mode", "यातायात बदलें", "ప్రయాణ విధానం మార్చండి"), local("Edit transport", "यातायात बदलें", "ప్రయాణ విధానం మార్చండి"));
    if (!trip.startDate) add(local("Add dates", "तारीख चुनें", "తేదీ ఎంచుకోండి"), local("Edit dates", "तारीख बदलें", "తేదీ మార్చండి"));
  } else if (inTrip && response.type === "itinerary") {
    if (response.data?.some(day => day.schedule?.length)) add(local("Save trip", "यात्रा सहेजें", "యాత్రను సేవ్ చేయండి"), local("Save my trip", "यात्रा सहेजें", "యాత్రను సేవ్ చేయండి"));
    add(local("Change dates", "तारीख बदलें", "తేదీ మార్చండి"), local("Edit dates", "तारीख बदलें", "తేదీ మార్చండి"));
    add(local("Review budget", "खर्च का विवरण", "బడ్జెట్ వివరాలు"), local("Show my budget breakdown", "खर्च का विवरण", "బడ్జెట్ వివరాలు"));
  } else if (response.type === "places" && Array.isArray(response.data) && response.data.length) {
    // Only refer to cards retained in this conversation. Never echo a
    // provider's free-form name as a command to change a plan.
    if (response.data[0]?.placeId && response.data[0].placeId === session?.lastNearbyResults?.[0]?.placeId) {
      add(local("First option", "पहला विकल्प", "మొదటి ఎంపిక"), local("Tell me about the first option", "पहला विकल्प", "మొదటి ఎంపిక"));
      if (response.data[1]?.placeId && response.data[1].placeId === session.lastNearbyResults[1]?.placeId)
        add(local("Second option", "दूसरा विकल्प", "రెండో ఎంపిక"), local("Tell me about the second option", "दूसरा विकल्प", "రెండో ఎంపిక"));
    }
  } else if (inTrip && /\b(trip|itinerary|route|travel|dates?|destination|transport|hotels?|stays?)\b/.test(raw)) {
    add(local("Review trip", "खर्च का विवरण", "బడ్జెట్ వివరాలు"), local("Show my budget breakdown", "खर्च का विवरण", "బడ్జెట్ వివరాలు"));
    add(local("Change dates", "तारीख बदलें", "తేదీ మార్చండి"), local("Edit dates", "तारीख बदलें", "తేదీ మార్చండి"));
  }

  return options.slice(0, 3);
};

module.exports = { makeSuggestions };
