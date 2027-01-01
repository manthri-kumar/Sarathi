"use strict";

const { tripDates, isBroadOrigin, suggestedDestination } = require("./TripInputService");
const { TRAIN_CLASSES } = require("./TrainService");
const { BUS_TYPES, FLIGHT_CLASSES } = require("./TransportService");

// Keep the original text in history. Canonical commands and normalized numbers
// are only used for routing, never for a provider price or a model-derived budget.
const choose = (language, en, hi, te) => language === "hi" ? hi : language === "te" ? te : en;
function languageFor(text, previous = "en") {
  if (/(?:in|speak|use|switch to)\s+english\b|अंग्रेज़?ी में|ఇంగ్లీష్‌లో/i.test(text)) return "en";
  if (/(?:in|speak|use|switch to)\s+telugu\b|తెలుగులో|तेलुगु में/i.test(text)) return "te";
  if (/(?:in|speak|use|switch to)\s+hindi\b|हिंदी में|हिन्दी में|హిందీలో/i.test(text)) return "hi";
  if (/[\u0c00-\u0c7f]|\b(marchandi|maarchandi|kavali|rojulu|cheppandi|nunchi|ki marchu)\b/i.test(text)) return "te";
  if (/[\u0900-\u097f]|\b(kar do|karo|chahiye|batao|badlo|badal do|ke liye)\b/i.test(text)) return "hi";
  return previous || "en";
}

const numbers = [
  "one एक ఒక ఒకటి ఒక్కరు", "two दो రెండు ఇద్దరు", "three तीन మూడు ముగ్గురు",
  "four चार నాలుగు నలుగురు", "five पाँच पांच ఐదు ఐదుగురు", "six छह छः ఆరు ఆరుగురు",
  "seven सात ఏడు ఏడుగురు", "eight आठ ఎనిమిది", "nine नौ తొమ్మిది", "ten दस పది",
  "eleven ग्यारह పదకొండు", "twelve बारह పన్నెండు", "thirteen तेरह పదమూడు", "fourteen चौदह పద్నాలుగు",
];
const countMap = new Map(numbers.flatMap((words, index) => words.split(" ").map(word => [word, index + 1])));
const normalized = text => text.normalize("NFC").replace(/[०-९౦-౯]/g, digit =>
  String(digit.charCodeAt(0) - (digit >= "౦" ? 0x0c66 : 0x0966))).replace(/[ \t]+/g, " ").trim();

function parseNumbers(text) {
  return text.replace(/[\p{L}\p{M}]+/gu, word => countMap.get(word.toLowerCase()) ?? word);
}

const commands = [
  [/^(?:हाँ|हां|అవును|సరే|haan)$/i, "yes"],
  [/^(?:नहीं|లేదు|వద్దు|కాదు|nahi)$/i, "no"],
  [/^(?:छोड़ो|छोड़ दें|దాటవేయండి|వదిలేయండి)$/i, "skip"],
  [/^(?:वर्तमान स्थान|मेरा स्थान|ప్రస్తుత ప్రదేశం|నా స్థానం)$/i, "current"],
  [/^(?:मुझे नहीं पता|आप चुनें|నాకు తెలియదు|మీరు ఎంచుకోండి)$/i, "you plan for me"],
  [/^(?:यात्रा की पुष्टि करें|పర్యటనను నిర్ధారించండి)$/i, "confirm trip"],
  [/^(?:यात्रा सहेजें|ट्रिप सेव करो|ట్రిప్ సేవ్ చేయండి|యాత్రను సేవ్ చేయండి)$/i, "save my trip"],
  [/^(?:खर्च का विवरण|बजट दिखाओ|బడ్జెట్ వివరాలు|ఖర్చులు చూపించండి)$/i, "show my budget breakdown"],
  [/^(?:सफ़?र सस्ता करो|खर्च कम करो|बजट कम करो|खर्च घटाएँ|ఖర్చు తగ్గించండి|బడ్జెట్ తగ్గించండి|make it cheaper|budget kam karo|inka takkuva)$/i, "make this trip cheaper"],
  [/^(?:मंज़?िल पर होटल खोजें|గమ్యస్థానంలో హోటళ్లు వెతకండి|find (?:budget )?(?:hotels?|stays?) there|वहाँ होटल खोजो|అక్కడ హోటళ్లు చూపించండి)$/i, "find hotels near my destination"],
  [/^(?:यातायात बदलें|ప్రయాణ విధానం మార్చండి)$/i, "edit transport"],
  [/^(?:तारीख बदलें|తేదీ మార్చండి)$/i, "edit dates"],
  [/^(?:ट्रेन|रेल|రైలు|ట్రైన్)$/i, "train"], [/^(?:बस|బస్సు|బస్)$/i, "bus"],
  [/^(?:विमान|फ्लाइट|విమానం|ఫ్లైట్)$/i, "flight"], [/^(?:कार|కారు)$/i, "car"],
  [/^(?:स्लीपर|స్లీపర్)$/i, "Sleeper"], [/^(?:इकोनॉमी|ఎకానమీ)$/i, "Economy"],
  [/^(?:साधारण|సాధారణ)$/i, "Ordinary"], [/^(?:बजट|బడ్జెట్)$/i, "budget"],
  [/^(?:मानक|स्टैंडर्ड|స్టాండర్డ్)$/i, "standard"], [/^(?:लग्जरी|లగ్జరీ)$/i, "luxury"],
];

function stepAnswer(text, step) {
  const command = commands.find(([pattern]) => pattern.test(text));
  if (command) return command[1];
  const value = parseNumbers(text);
  if (/^(?:days|travellers|budget)$/.test(step) && /^\d+$/.test(value)) return value;
  if (step === "budget") return value.replace(/\s*(?:रुपये|रुपए|రూపాయలు|రూపాయల)$/u, "");
  return text;
}

const prompts = {
  source: ["आप किस शहर से निकलेंगे?", "మీరు ఏ నగరం నుంచి బయలుదేరుతారు?"],
  travellers: ["कुल कितने लोग यात्रा करेंगे?", "మొత్తం ఎంతమంది ప్రయాణిస్తారు?"],
  days: ["कितने दिनों की यात्रा है? (1–14)", "ఎన్ని రోజులు ప్రయాణిస్తారు? (1–14)"],
  budget: ["पूरी यात्रा का आपका कुल बजट रुपये में कितना है? छोड़ने के लिए ‘skip’ लिखें।", "మొత్తం ప్రయాణానికి మీ బడ్జెట్ రూపాయల్లో ఎంత? దాటవేయడానికి ‘skip’ అని రాయండి."],
  destination: ["आप कहाँ जाना चाहेंगे?", "మీరు ఎక్కడికి వెళ్లాలనుకుంటున్నారు?"],
  transport: ["कैसे जाना चाहेंगे?\n1. ट्रेन\n2. कार\n3. बस\n4. विमान", "ఎలా వెళ్లాలనుకుంటున్నారు?\n1. రైలు\n2. కారు\n3. బస్సు\n4. విమానం"],
  hotel: ["कैसा ठहराव चाहिए?\n1. बजट\n2. मानक\n3. लग्जरी\nहोटल न चाहिए तो ‘no’ लिखें।", "ఎలాంటి బస కావాలి?\n1. బడ్జెట్\n2. స్టాండర్డ్\n3. లగ్జరీ\nహోటల్ అవసరం లేకుంటే ‘no’ అని రాయండి."],
  dates: ["यात्रा किस दिन शुरू होगी? YYYY-MM-DD में तारीख लिखें या ‘skip’ लिखें।", "ప్రయాణం ఎప్పుడు మొదలవుతుంది? YYYY-MM-DD రూపంలో తేదీ ఇవ్వండి లేదా ‘skip’ అని రాయండి."],
  car_fuel: ["कौन सा ईंधन?\n1. पेट्रोल\n2. डीज़ल\n3. CNG\n4. EV", "ఏ ఇంధనం వాడతారు?\n1. పెట్రోల్\n2. డీజిల్\n3. CNG\n4. EV"],
  train_class: ["ट्रेन की श्रेणी चुनें।", "రైలు తరగతి ఎంచుకోండి."],
  flight_class: ["उड़ान की श्रेणी चुनें।", "విమాన తరగతి ఎంచుకోండి."],
  bus_type: ["बस का प्रकार चुनें।", "బస్సు రకం ఎంచుకోండి."],
};
const menus = { train_class: TRAIN_CLASSES, flight_class: FLIGHT_CLASSES, bus_type: BUS_TYPES };

function recap(trip, lang) {
  const budget = trip.budget != null ? "₹" + trip.budget.toLocaleString("en-IN") : null;
  return [
    [trip.source, trip.destination].filter(Boolean).join(" → "),
    trip.travellers && trip.travellers + choose(lang, " travellers", " यात्री", " మంది"),
    trip.days && trip.days + choose(lang, " days", " दिन", " రోజులు"),
    budget && choose(lang, "Your budget ", "आपका बजट ", "మీ బడ్జెట్ ") + budget,
    trip.startDate && [trip.startDate, trip.endDate].filter(Boolean).join(" – "),
  ].filter(Boolean).join(" · ");
}

// Only localize known planner responses. Never translate, recompute, or replace
// quote fields, research results, model text or unrelated tool errors.
function localizeResponse(s, original, payload) {
  const lang = s.language || "en";
  const body = { ...payload, language: lang };
  const trip = s.trip || {};
  if (body.error || body.localized || !["hi", "te"].includes(lang)) return body;
  const say = (hi, te) => lang === "hi" ? hi : te;
  const text = body.reply || "";
  const step = body.plannerStep || s.step;
  if (body.type === "tripSummary" && body.summary?.pricing?.completeTotal == null) {
    body.reply = [recap(trip, lang), say("मौजूदा कीमतों की पुष्टि नहीं हुई है। बजट में यात्रा संभव है या नहीं, अभी तय नहीं कर सकते।",
      "ప్రస్తుత ధరలు ధృవీకరించలేదు. ఈ ప్రయాణం మీ బడ్జెట్‌లో అవుతుందో ఇంకా చెప్పలేను.")].filter(Boolean).join("\n\n");
  } else if (/^Saved your /.test(text) && body.tripId) {
    body.reply = say("आपकी यात्रा सहेज ली गई है।", "మీ ప్రయాణాన్ని సేవ్ చేశాను.");
  } else if (/^I have your plan as/.test(text)) {
    const idea = suggestedDestination(trip);
    body.reply = recap(trip, lang) + "\n\n" + (idea
      ? say("पास में " + idea + " एक विकल्प है। कीमतों की पुष्टि बाकी है। क्या यहीं चलें?", "సమీపంలో " + idea + " ఒక ఎంపిక. ధరలు ఇంకా ధృవీకరించలేదు. అక్కడికి వెళ్దామా?")
      : say("पास का कोई शहर बताएं। कीमतों की पुष्टि बाकी है।", "సమీపంలోని నగరం చెప్పండి. ధరలు ఇంకా ధృవీకరించలేదు."));
  } else if (/^(?:Enter a valid start date|Please enter 1–14 days|Please enter 1–50|❌ Please enter a valid budget)/.test(text)) {
    body.reply = say("कृपया सही जानकारी दें। ", "దయచేసి సరైన వివరాలు ఇవ్వండి. ") + (prompts[step]?.[lang === "hi" ? 0 : 1] || "");
  } else if (Object.hasOwn(prompts, step) && /(?:^|\n)(?:First — where|How would you like to travel|Choose |🚆|🚌|✈️|⛽|🏨|Switched to|📍 No problem|💰 Sure|What's your total|How many travellers|And how many|What is your start|Where would you like)| is a region\./.test(text)) {
    const menu = menus[step]?.map((name, i) => (i + 1) + ". " + name).join("\n");
    const prefix = /(?:I need that to check|is a region)/.test(text)
      ? say("कृपया राज्य की जगह शहर का नाम दें।", "రాష్ట్రం బదులుగా నగరం పేరు చెప్పండి.")
      : recap(trip, lang);
    body.reply = [prefix, prompts[step][lang === "hi" ? 0 : 1], menu].filter(Boolean).join("\n\n");
  }
  return body;
}

const city = value => {
  if (!value) return "";
  const candidate = value.trim().replace(/^(?:to|from|for|in)\s+/i, "").replace(/[.!?।,]+$/u, "");
  if (!/^[\p{L}\p{M}.'’ -]{2,70}$/u.test(candidate) || candidate.split(/\s+/).length > 4 ||
      /\b(?:there|here|this|it|instead|days?|nights?|train|bus|car|flight|budget|hotel|trip|people|travellers?|me|unknown|somewhere|anywhere)\b/i.test(candidate)) return "";
  return candidate.replace(/\b[a-z]/g, letter => letter.toUpperCase());
};

function readRoute(text) {
  const trip = {};
  const latin = /\bfrom\s+([\p{L}\p{M}.'’ -]{2,70}?)\s+to\s+(.+)/iu.exec(text)
    || /^([\p{L}\p{M}.'’ -]{2,70}?)\s+to\s+(.+)/iu.exec(text);
  const regional = /([\p{L}\p{M}.'’-]+)\s+(?:से|నుంచి|నుండి|nunchi|nundi|se)\s+([\p{L}\p{M}.'’-]+)/iu.exec(text);
  const to = /\b(?:trip|tour|holiday|journey|itinerary|vacation)\s+to\s+(.+)/i.exec(text);
  const parts = regional || latin;
  const destination = (parts?.[2] || to?.[1] || "").split(/\s+(?:for|with|under|by|on|in|from|via|and|budget|trip|plan|starting|leaving|tak|ki|के|तक|వరకు|కి|కు)(?:\s|$)|[,।?!₹\d]/i)[0];
  const source = city(parts?.[1]) || text.match(/\bfrom\s+(.+?)(?:\s+(?:for|with|under|by|on|via|budget|starting|to)\b|[,!?.₹\d]|$)/i)?.[1];
  if (city(source)) trip.source = city(source);
  if (city(destination)) trip.destination = city(destination);
  return trip;
}

const modes = [
  ["train", /\btrain\b|ट्रेन|रेल|రైలు|ట్రైన్/i], ["car", /\bcar\b|कार(?:\s|$)|కారు/i],
  ["bus", /\bbus\b|बस(?:\s|$)|బస్సు|బస్/i], ["flight", /\bflight\b|फ्लाइट|विमान|విమానం|ఫ్లైట్/i],
];

function preferences(text) {
  const preferences = {};
  if (/\bnon[ -]?veg(?:etarian)?\b|मांसाहारी|మాంసాహారం/i.test(text)) preferences.diet = "non-vegetarian";
  else if (/\b(?:vegetarian|veg)\b|शाकाहारी|శాకాహార/i.test(text)) preferences.diet = "vegetarian";
  else if (/\bvegan\b|वीगन|వీగన్/i.test(text)) preferences.diet = "vegan";
  if (/\b(?:relaxed|slow) pace\b|आराम से|నెమ్మదిగా/i.test(text)) preferences.pace = "relaxed";
  if (/\bwheelchair\b|व्हीलचेयर|వీల్‌?చైర్/i.test(text)) preferences.accessibility = "wheelchair";
  return preferences;
}

function prepareTurn(s, original) {
  const text = normalized(original);
  const lang = s.language = languageFor(text, s.language);
  const say = (...args) => choose(lang, ...args);
  const input = parseNumbers(text);
  const normal = { raw: stepAnswer(text, s.step) };
  const answer = reply => ({ raw: text, reply });
  const current = s.trip || {};
  const active = Boolean(s.step || current.destination || current.source);

  // Resolve acceptance against this thread's stored proposal before interpreting
  // it as an answer to a wizard question or as a new destination.
  if (/^(?:(?:ok(?:ay)?|yes|sure)[, ]+(?:then )?)?(?:continue(?: with (?:that|this)(?: (?:plan|itinerary))?)?|go ahead(?: with (?:that|this))?|let's do (?:that|it)|that one|sounds good)[.!।]?$/iu.test(text)
      || /^(?:ठीक है[, ]*(?:इसी|उसी) (?:योजना|प्लान) के साथ आगे बढ़ो|(?:సరే[, ]*)?(?:అదే|ఆ) (?:ప్లాన్|ప్రణాళిక)తో కొనసాగించండి|(?:సరే[, ]*)?దానితో కొనసాగించండి)[.!।]?$/u.test(text)) {
    const options = [...new Set(Array.isArray(current.destinationIdeas) ? current.destinationIdeas : [])];
    const last = (s.transcript?.length ? s.transcript : s.history)?.at(-1);
    // Older threads may only have a single recommendation in the saved reply.
    // Require an explicit proposal sentence before recovering it as a draft.
    const proposal = last?.role === "assistant" && typeof last.content === "string" &&
      parseNumbers(normalized(last.content.replace(/\*\*/g, ""))).match(
        /(?:^|\n)(?:I recommend|I'd suggest|I suggest) (?:a )?(\d{1,2})[- ]day (?:trip|itinerary) (?:to|in) ([\p{L}\p{M} .'-]{2,70})(?=[.!?]|$)/iu);
    const destination = current.destination || current.suggestedDestination || (options.length === 1 ? options[0] : "")
      || (!options.length && proposal ? city(proposal[2]) : "");
    if (!destination) {
      if (!options.length) return normal;
      return answer(say("Which option should I use? Reply with its name or number.",
        "कौन सा विकल्प चुनूँ? उसका नाम या नंबर बताएं।", "ఏ ఎంపికను ఉపయోగించాలి? పేరు లేదా సంఖ్య చెప్పండి."));
    }
    s.trip = current;
    if (!current.days && proposal && city(proposal[2]) === destination && Number(proposal[1]) >= 1 && Number(proposal[1]) <= 14) {
      current.days = Number(proposal[1]);
      if (current.startDate) Object.assign(current, tripDates(current.startDate,current.days) || {});
    }
    if (current.destination !== destination) {
      Object.assign(current, { destination, itinerary: null, distanceKm: null, travelTime: null, selectedPlaces: [] });
      delete current.destinationIdeas;
      delete current.suggestedDestination;
    }
    s.activeCity = s.conversationCity = destination;
    return { raw: text, continuePlan: Boolean(current.source && current.days), advance: true };
  }

  if (/^(?:नमस्ते|नमस्कार|హాయ్|నమస్కారం)[!।]?$/u.test(text)) {
    return answer(say("Where would you like to go?", "नमस्ते! आप कहाँ जाना चाहेंगे?", "నమస్కారం! మీరు ఎక్కడికి వెళ్లాలనుకుంటున్నారు?"));
  }
  if (/^(?:(?:please )?(?:reply|respond|speak|answer|continue|switch) (?:in|to) (?:English|Hindi|Telugu)|हिंदी में (?:बताओ|बात करो|जवाब दो)|తెలుగులో (?:చెప్పండి|మాట్లాడండి))[.!।]?$/iu.test(text)) {
    return answer([say("I'll reply in English.", "मैं हिंदी में जवाब दूँगा।", "ఇకపై తెలుగులో సమాధానం ఇస్తాను."), recap(current, lang)].filter(Boolean).join("\n\n"));
  }
  if (normal.raw !== text && commands.some(([pattern]) => pattern.test(text))) return normal;

  // Resolve ordinal references only against the user's actual last result set.
  const ordinal = input.match(/^(?:tell me about |show me |what about |select |the )*(first|second|third|fourth|1st|2nd|3rd|4th|पहला|दूसरा|तीसरा|पहले|दूसरे|మొదటి|రెండవ|రెండో|మూడో)(?: (?:option|one|hotel|place|विकल्प|होटल|ఎంపిక|హోటల్))?(?: के बारे में बताओ| గురించి చెప్పండి)?[.?।]?$/iu);
  if (ordinal) {
    const index = [/^(?:first|1st|पहला|पहले|మొదటి)$/i, /^(?:second|2nd|दूसरा|दूसरे|రెండవ|రెండో)$/i, /^(?:third|3rd|तीसरा|మూడో)$/i, /^(?:fourth|4th)$/i].findIndex(re => re.test(ordinal[1]));
    const item = s.lastNearbyResults?.[index];
    if (!item?.name) return answer(say("Which place do you mean? Please name it.", "कृपया उस जगह का नाम बताएं।", "దయచేసి ఆ ప్రదేశం పేరు చెప్పండి."));
    s.activePlace = item.name;
    s.activePlaceId = item.placeId || null;
    s.activePlaceType = s.lastNearbyIntent?.replace(/^nearby_/, "") || null;
    return answer([item.name, item.address, say("Current hours and prices need verification.", "समय और कीमतों की पुष्टि बाकी है।", "సమయాలు, ధరలు ఇంకా ధృవీకరించాలి.")].filter(Boolean).join("\n"));
  }

  const request = /\b(?:plan(?:ning)?(?: me)? (?:a |an |my |our |new )?(?:.{0,35}\b)?(?:trip|tour|holiday|journey|vacation|itinerary)|new trip)\b|^trip (?:to|from)\b|(?:यात्रा|ट्रिप|सफ़?र|ప్రయాణం|ట్రిప్|యాత్ర).{0,30}(?:प्लान|बनाओ|चाहिए|కావాలి|ప్లాన్)|(?:प्लान|ప్లాన్).{0,25}(?:यात्रा|ట్రిప్)/iu.test(text);
  const route = readRoute(input);
  const newTrip = request || (!active && route.source && route.destination && /(?:days?|दिन|రోజు|budget|बजट|బడ్జెట్|₹)/iu.test(text));
  if (!newTrip && !active) return normal;
  if (!newTrip && (/(?:^|\s)(?:don't|do not|avoid|without|not|no more than|मत|नहीं|వద్దు)(?:\s|$)/i.test(text) && !/होटल नहीं|హోటల్ వద్దు/u.test(text) ||
      /^(?:how much|what|can i|will|is |are |show|list|where|compare|find|check|tell me|why|how many|should i|क्या|कितना|ఎంత)/i.test(text))) return normal;

  const patch = newTrip ? route : {};
  const extraDays = !newTrip && Number.isInteger(current.days) && input.match(
    /^(?:please )?(?:add (\d+) (?:more )?days?|(?:make it )?(\d+) more days?|(?:add )?(\d+) और दिन(?: जोड़ो| बढ़ाओ)|(?:ఇంకా )?(\d+) రోజులు (?:జోడించండి|పెంచండి))[.!।]?$/iu);
  const dates = input.match(/\b\d{4}-\d{2}-\d{2}\b/g) || [];
  const count = input.match(/(?:^|[^\d.,-])(\d+)[ -]*(?:days?\b|weeks?\b|दिन|हफ्त|सप्ताह|రోజు|వార|rojulu\b|din\b)/iu);
  const group = input.match(/(?:^|[^\d.,-])(\d+)[ -]*(?:people\b|persons?\b|adults?\b|travell?ers?\b|members?\b|लोग|यात्री|व्यक्ति|మంది|ప్రయాణికు|log\b|mandi\b)/iu)
    || input.match(/(?:travell?ers?|people|यात्री|ప్రయాణికులు)\s*(?:to|:|=)?\s*(\d+)(?![\d.,])/iu);
  if (extraDays) patch.days = current.days + Number(extraDays.slice(1).find(Boolean));
  else if (count) patch.days = Number(count[1]) * (/week|हफ्त|सप्ताह|వార/i.test(count[0]) ? 7 : 1);
  if (group) patch.travellers = Number(group[1]);
  if (!group && /ఇద్దరు|ముగ్గురు|నలుగురు|ఐదుగురు|ఆరుగురు|ఏడుగురు/u.test(text))
    patch.travellers = countMap.get(text.match(/ఇద్దరు|ముగ్గురు|నలుగురు|ఐదుగురు|ఆరుగురు|ఏడుగురు/u)[0]);

  // Budget is an explicit user-supplied INR limit. Do not mix other currencies
  // or infer it from dates, room rates, train numbers or unrelated amounts.
  const compact = input.replace(/(?<=\d),(?=\d)/g, "");
  const budget = compact.match(/(?:\b(?:under|budget|budjet|within|make it|set it to|limit)\b|बजट|బడ్జెట్)\s*(?:to|is|of|at|को|का|:|=)?\s*(?:₹|inr|rs\.?)?\s*(\d+)\s*(k\b|thousand|हज़?ार|వేలు)?(?![\d.-])/iu)
    || compact.match(/(?:₹|inr\b|rs\.?)\s*(\d+)\s*(k\b|thousand|हज़?ार|వేలు)?(?![\d.-])/iu)
    || compact.match(/(\d+)\s*(k\b|thousand|हज़?ार|వేలు)?\s*(?:रुपये|रुपए|రూపాయలు|రూపాయల|rupees\b|budget\b|बजट|బడ్జెట్)/iu);
  if (budget && !/(?:per (?:night|person|day)|each\b|price|fare|costs?|charges?|किराया|ధర|खर्च कितना)/i.test(text) &&
      !/^(?:make it|set it to)\s*\d{1,2}\s*$/i.test(budget[0]) &&
      (newTrip || s.step === "budget" || /(?:budget|under|within|budjet|make it|set it|बजट|బడ్జెట్|कर दो|మార్చ|^₹[\d,\s]+$)/iu.test(text)) &&
      !/^\s*(?:days?|weeks?|people|travell?ers?|adults?|दिन|రోజు|మంది|लोग)/i.test(compact.slice(budget.index + budget[0].length))) {
    patch.budget = Number(budget[1]) * (budget[2] ? 1000 : 1);
  }
  if (/(?:[$€£]|\b(?:usd|eur|gbp|dollars?)\b)/i.test(text) && (newTrip || /budget|make it|बजट|బడ్జెట్/i.test(text))) {
    return answer(say("Please specify your total budget in INR.", "कृपया कुल बजट भारतीय रुपये में दें।", "మొత్తం బడ్జెట్ భారత రూపాయల్లో ఇవ్వండి."));
  }
  if (!newTrip) {
    const change = input.match(/^(?:(?:please )?(?:change|switch|update|set|move) (?:the |my |our )?(?:destination|city|trip)(?: to)?|(?:let's )?go to|destination[: ]|मंज़?िल|गंतव्य|గమ్యస్థానా?న్ని|గమ్యస్థానం)\s*(.+?)(?:\s+(?:instead|कर दो|करो|बदलो|కు మార్చండి|కి మార్చండి|మార్చండి))?[.!।]?$/iu);
    const named = change && city(change[1].split(/\s+(?:and|for|under|by|with|on|और|మరియు)\s+|,/iu)[0]);
    if (named) patch.destination = named;
    const origin = input.match(/^(?:change (?:my |the )?(?:origin|source|starting city) to|start from|leave from)\s+(.+)$/i);
    if (origin && city(origin[1])) patch.source = city(origin[1]);
  }
  const selectedModes = modes.filter(([, pattern]) => pattern.test(text));
  if (selectedModes.length === 1 && (newTrip || /^(?:please )?(?:switch|change|go by|take|use|travel by|by |let's take|prefer)|से (?:जाना|चल|कर|जाएं)|బదులు|లో వెళ్|మార్చ|से चलो|se chalo/i.test(text)))
    patch.transport = selectedModes[0][0];

  if (/(?:no hotel|skip (?:the )?hotel|होटल नहीं|హోటల్ వద్దు)/iu.test(text)) patch.hotelType = "none";
  else if (/(?:hotel|stay|room|accommodation|होटल|होटेल|హోటల్|బస)/iu.test(text)) {
    if (/\bbudget (?:hotels?|stay|room)\b|बजट होटल|బడ్జెట్ హోటల్/iu.test(text)) patch.hotelType = "budget";
    else if (/standard|मानक|स्टैंडर्ड|స్టాండర్డ్/iu.test(text)) patch.hotelType = "standard";
    else if (/luxury|लग्जरी|లగ్జరీ/iu.test(text)) patch.hotelType = "luxury";
  }
  const prefs = preferences(text);
  if (newTrip || /(?:interested in|like to see|prefer|interests?|fans? of|रुचि|पसंद|ఆసక్తి|ఇష్టం)/iu.test(text)) {
    const interests = Object.entries({temple:/temples?|मंदिर|ఆలయ/iu, heritage:/heritage|history|इतिहास|చరిత్ర/iu,
      nature:/nature|forests?|प्रकृति|ప్రకృతి/iu, beach:/beaches|beach|समुद्र|బీచ్/iu, food:/food|cuisine|खाना|ఆహారం/iu,
      adventure:/adventure|trekking|रोमांच|సాహస/iu}).filter(([,test])=>test.test(text)).map(([key])=>key);
    if (interests.length) { prefs.interests=interests; patch.interest=interests[0]; }
  }
  const rooms = input.match(/\b(\d{1,2})\s+rooms?\b/iu);
  if (rooms) {
    if (+rooms[1]<1 || +rooms[1]>(patch.travellers || current.travellers || 50))
      return answer(say("Check the room and traveller counts.", "कमरों और यात्रियों की संख्या जाँचें।", "గదులు, ప్రయాణికుల సంఖ్య తనిఖీ చేయండి."));
    patch.rooms=+rooms[1];
  }
  if (Object.keys(prefs).length) patch.preferences = { ...(newTrip ? {} : current.preferences), ...prefs };
  if (dates.length && (newTrip || /date|start|depart|change|move|तारीख|शुरू|తేదీ|మొదలు/i.test(input))) {
    patch.startDate = dates[0];
    if (dates.length > 1) {
      const duration = (Date.parse(dates[1]) - Date.parse(dates[0])) / 86400000 + 1;
      if (dates.length !== 2 || !tripDates(dates[1], 1) || (patch.days && patch.days !== duration)) {
        return answer(say("Please check the dates and trip duration.", "कृपया तारीखें और यात्रा के दिन जाँचें।", "తేదీలు, ప్రయాణ రోజుల సంఖ్య తనిఖీ చేయండి."));
      }
      patch.days = duration;
    }
  }
  if (!Object.keys(patch).length && (!newTrip || !/^(?:plan (?:a )?(?:new )?trip|यात्रा प्लान करो|ట్రిప్ ప్లాన్ చేయండి)[.!।]?$/iu.test(text))) return normal;
  if (patch.days !== undefined && !(patch.days >= 1 && patch.days <= 14)) return answer(say("Choose 1–14 days.", "1–14 दिन चुनें।", "1–14 రోజులు ఎంచుకోండి."));
  if (patch.travellers !== undefined && !(patch.travellers >= 1 && patch.travellers <= 50)) return answer(say("Choose 1–50 travellers.", "1–50 यात्री चुनें।", "1–50 మంది ప్రయాణికులను ఎంచుకోండి."));
  if (patch.budget !== undefined && (!Number.isSafeInteger(patch.budget) || patch.budget < 1)) return answer(say("Enter a positive whole budget in INR.", "बजट रुपये में पूर्ण धनात्मक संख्या में दें।", "బడ్జెట్‌ను రూపాయల్లో ధన పూర్ణ సంఖ్యగా ఇవ్వండి."));
  const trip = newTrip ? {
    roundTrip: !/\bone[- ]way\b/i.test(text), transportDetails: {},
    tripType: /temple|मंदिर|ఆలయ/iu.test(text) ? "temple" : /family|परिवार|కుటుంబ/iu.test(text) ? "family" : "general",
    ...patch,
  } : { ...current, ...patch };
  if (trip.rooms > trip.travellers || trip.days === 1 || trip.hotelType === "none") delete trip.rooms;
  if (patch.startDate || (patch.days && trip.startDate)) {
    const valid = tripDates(trip.startDate, trip.days || 1);
    if (!valid) return answer(say("Choose a valid future date in YYYY-MM-DD format.", "सही आगामी तारीख YYYY-MM-DD में दें।", "రాబోయే సరైన తేదీని YYYY-MM-DD రూపంలో ఇవ్వండి."));
    trip.endDate = trip.days ? valid.endDate : null;
    trip.skipDates = false;
  }
  if (patch.source && isBroadOrigin(patch.source)) {
    trip.sourceRegion = patch.source;
    trip.source = null;
  } else if (patch.source) trip.sourceRegion = null;
  if (patch.transport && current.transport !== patch.transport) {
    trip.transportDetails = {};
    trip.carFuelType = null;
  }
  if (newTrip || patch.destination || patch.source) {
    trip.distanceKm = trip.travelTime = null;
    if (newTrip || patch.destination) {
      trip.selectedPlaces = [];
      delete trip.suggestedDestination;
      s.activeCity = s.conversationCity = trip.destination || null;
      s.activeTopic = s.activePlace = s.activePlaceType = s.activePlaceId = s.lastNearbyIntent = null;
      s.lastNearbyResults = [];
    }
    if (trip.transportDetails?.trainNumber) {
      const { trainNumber, ...details } = trip.transportDetails;
      trip.transportDetails = details;
    }
  }
  trip.itinerary = null;
  s.trip = trip;
  return { raw: text, advance: true, prefix: recap(trip, lang) ? recap(trip, lang) + "\n\n" : "" };
}

module.exports = { prepareTurn, localizeResponse, languageFor, choose };
