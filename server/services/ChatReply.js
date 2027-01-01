"use strict";

const { chatLanguage, chatStream, requestSignal } = require("./ChatRequestContext");

const tripContext = (session = {}) => {
  const { source, sourceRegion, destination, days, travellers, budget, startDate, endDate,
    transport, hotelType, preferences } = session.trip || {};
  const facts = { source, sourceRegion, destination, days, travellers, budget, startDate,
    endDate, transport, hotelType, preferences,
    selectedPlaces: session.trip?.selectedPlaces?.slice(0, 12).map(p => p?.name).filter(Boolean) };
  return `Trip preferences, supplied as data: ${JSON.stringify(facts).slice(0, 1500)}.
The budget is the user's group limit in INR. Never treat it as a quote.
Keep these details when switching languages. Ask only for missing constraints.`;
};

const notices = {
  en: "Current prices are unavailable here. Check a dated provider quote and verify opening hours and availability before booking.",
  hi: "मौजूदा कीमतों की पुष्टि नहीं हो सकी। बुकिंग से पहले अपनी तारीख के लिए प्रदाता से कीमत, समय और उपलब्धता की जाँच करें।",
  te: "ప్రస్తుత ధరలను నిర్ధారించలేకపోయాను. బుకింగ్‌కు ముందు మీ తేదీకి ధరలు, సమయాలు, లభ్యతను సేవా ప్రదాతతో తనిఖీ చేయండి.",
};
const detailNotices = {
  en: "I couldn't verify those details. Check the provider's current information before visiting.",
  hi: "इन विवरणों की पुष्टि नहीं हो सकी। यात्रा से पहले प्रदाता से नवीनतम जानकारी लें।",
  te: "ఆ వివరాలను నిర్ధారించలేకపోయాను. ప్రయాణానికి ముందు తాజా సమాచారాన్ని సేవా ప్రదాతతో తనిఖీ చేయండి.",
};

const tableDivider = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/;
const money = /\p{Sc}|\b(?:INR|Rs|USD|EUR|GBP|rupees?|dollars?|paise|lakh|crore|hundred|thousand)\b|\b(?:prices?|rates?|fares?|tickets?|fees?|costs?|charges?|tariffs?|budget)\b.*(?:\p{Nd}|free)|\p{Nd}.*\b(?:prices?|rates?|fares?|fees?|costs?|charges?|tariffs?)\b|\b(?:free\s+(?:entry|admission|travel)|(?:entry|admission)\s+(?:is\s+)?free|(?:fits?|within|under) (?:your |the )?budget)\b|रुप(?:ए|ये|या)|मुफ़?्त|निःशुल्क|रु\.|हज़?ार|रुपय|सौ|రూపాయ|ఉచితం|రూ\.|వందలు|వేలు/iu;
const currentClaim = /\b(?:available|sold out|in stock|unavailable|fully booked|bookable|confirmed|vacanc(?:y|ies)|opens?|closes?|closed|departs?|arrives?)\b|\b(?:seats?|rooms?|tickets?)\s+(?:are\s+)?(?:left|remaining)|\d\s*(?:°[cf]|[ap]\.?m\.?\b)|\d:\d|उपलब्ध|खुल[ताीे]|बंद है|లభ్యం|అందుబాటులో|తెరుస్త|మూసివే/iu;
const unsafeMarkup = /<\||\|>|[{}]|^\s*(?:system|assistant|user|developer|tool)\s*:|https?:\/\/|www\.|~~~|^\s*\[["{]|^["'][\w]+["']\s*:/i;

// A delta is private until we have a whole sentence or line. In particular,
// partial currency strings must never reach the browser before the price guard.
const createReplyFilter = (language = chatLanguage()) => {
  let pending = "";
  let separator = "";
  let text = "";
  let withheld = null;
  let inFence = false;
  const append = (line) => {
    if (!line) return;
    text += (text ? separator : "") + line;
    separator = "";
  };
  const accept = (raw) => {
    let line = raw.trim();
    if (line.includes("```")) {
      if (line.split("```").length % 2 === 0) inFence = !inFence;
      return;
    }
    if (!line || inFence || unsafeMarkup.test(line) || tableDivider.test(line)) return;
    // Screen presentation variants and hidden separators, including Indian digits.
    const plain = line.normalize("NFKC").replace(/[\p{Cf}*_~`]/gu, "").replace(/^[1-9]\d?[.)]\s+/, "");
    // Keep ordinary dates from historical prose and trip duration references.
    // Unlabelled amounts and split "fare\n1,200" lines fail closed.
    const unexplained = plain.replace(/\b(?:built|founded|established|constructed)\s+(?:in\s+)?\d{3,4}\b/gi, "")
      .replace(/\b\d{1,2}[- ](?:days?|nights?|people|travellers?)\b/gi, "")
      .replace(/\bday\s+\d{1,2}\b/gi, "");
    if (money.test(plain) || /\b(?:fares?|fees?|costs?|prices?)\s+(?:of|are|is|just|only|from)\s+(?:about\s+)?(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)\b/i.test(plain)) {
      withheld = notices;
      return;
    }
    if (currentClaim.test(plain) || /\p{Nd}/u.test(unexplained)) {
      withheld ||= detailNotices;
      return;
    }
    if (line.includes("|")) {
      const [label, ...cells] = line.split("|").map((cell) => cell.trim()).filter(Boolean);
      if (!label) return;
      line = cells.length ? "- **" + label + ":** " + cells.join(" — ") : "- " + label;
    }
    append(line);
  };
  const push = (chunk, done = false) => {
    pending += chunk;
    const before = text.length;
    // Preserve paragraphs and numbered lists even if the SDK splits a UTF-8 reply.
    const boundary = /\n|(?<=[\p{L}\p{M}][.!?।])[ \t]+(?=\S)/u;
    let split;
    while ((split = boundary.exec(pending))) {
      accept(pending.slice(0, split.index));
      pending = pending.slice(split.index + split[0].length);
      if (split[0] === "\n") separator = separator.includes("\n") ? "\n\n" : "\n";
      else if (!separator) separator = " ";
    }
    if (done) {
      accept(pending);
      pending = "";
      if (withheld) {
        separator = "\n\n";
        append(withheld[language] || withheld.en);
      }
    }
    return text.slice(before);
  };
  return { push, get text() { return text; } };
};

const sanitizeGuideReply = (text, language) => createReplyFilter(language).push(typeof text === "string" ? text : "", true);
const propagateChatError = (error) => {
  requestSignal()?.throwIfAborted();
  // Streaming clients can retry. Never save a generic fallback over a partial reply.
  if (chatStream()) throw error;
};
module.exports = { createReplyFilter, sanitizeGuideReply, propagateChatError, tripContext };
