"use strict";
const { research } = require("../researchService");
const { resolveTempleIdentity } = require("./templeIdentity");
const { requestSignal } = require("../ChatRequestContext");
const { choose } = require("../ChatLanguageService");

const important = /histor(?:y|ical)|found(?:er|ed)|architecture|inscription|who built|when was .*built|deit(?:y|ies)|dedicated to|religious|legends?|mythology|traditions?|festivals?|rituals?|darshan|temple (?:story|timings?|hours?)|opening hours|entry fee|इतिहास|किसने बन|देवता|वास्तु|दर्शन|पूजा|उत्सव|చరిత్ర|కట్టించారు|దేవత|దర్శన|పూజ|ఉత్సవ|శాసన/iu;
function isHeritageQuestion(message,session) {
  if (/\b(?:plan|organise|arrange|book)\b.*\btrip\b/i.test(message)) return false;
  return important.test(message) || (session.activePlaceType === "temple" &&
    /when|timing|time|open|close|story|significance|origin|meaning|समय|कब|సమయ|ఎప్పుడు/iu.test(message));
}

const current = /timings?|hours?|fee|tickets?|opening|closing|darshan|today|समय|दर्शन|शुल्क|ధర|దర్శన|సమయం/iu;
function policyFor(identity, message, language) {
  return {
    entityName:identity.name, placeId:identity.placeId, verifiedWebsite:identity.website, language,
    location:{city:identity.city,address:identity.address,lat:identity.lat,lng:identity.lng},
    claimType:current.test(message)?"operational":"historical",
    requiredFreshness:current.test(message)?"current":"historical", signal:requestSignal(),
  };
}
function present(result,language="en") {
  const uncertain = choose(language,
    "I couldn't verify that detail for this place. Check the official source before visiting.",
    "इस स्थान के लिए उस जानकारी की पुष्टि नहीं हो सकी। जाने से पहले आधिकारिक स्रोत देखें।",
    "ఈ ప్రదేశానికి సంబంధించిన ఆ వివరాన్ని నిర్ధారించలేకపోయాను. వెళ్లే ముందు అధికారిక సమాచారం చూడండి.");
  const sources = result?.claims?.length ? result.sources : [];
  const reply = sources.length && result.answer ? result.answer.replace(/\[SOURCE ([\w:-]+)\]/g, (_,id) =>
    "["+(sources.findIndex(doc=>doc.sourceId===id)+1)+"]") : uncertain;
  const partial = sources.length && result.status==="partial";
  return {localized:true, reply:partial ? reply+"\n\n"+choose(language,
    "Some details lack independent confirmation.", "कुछ विवरणों की स्वतंत्र पुष्टि नहीं हुई है।", "కొన్ని వివరాలకు స్వతంత్ర నిర్ధారణ లేదు.") : reply,
    research:{status:sources.length?result.status:"unavailable",sources,missing:result?.missing||[uncertain]}};
}
async function guideAnswer(session, question, run=research) {
  const language = session.language || "en";
  const match = question.match(/(?:^|(?:history|architecture|deity|rituals|festivals|story|timings|legend|hours|significance|know|tell me) (?:of|for|about|at) )([\p{L}\p{M}.' -]{2,80}?\s(?:temple|mandir|kovil))\b(?:\s+(?:in|at)|,)?\s*([\p{L}\p{M} -]{2,50})?[?.!]*$/iu);
  const name = match?.[1]?.replace(/^.*\b(?:of|for|about|at)\s+/iu,"").trim();
  const city = match?.[2]?.trim() || session.conversationCity || session.trip?.destination;
  let identity;
  if (name && city) identity = {name,city};
  else if (!name && session.activePlaceId && session.activePlaceType==="temple" &&
      !/[\p{L}\p{M}]+\s+(?:temple|mandir|kovil)\b/iu.test(question.replace(/\b(?:the|this|that) temple\b/gi,""))) {
    identity = await resolveTempleIdentity(session.activePlaceId,{signal:requestSignal()}).catch(()=>null);
  } else if (!name && session.activePlace && session.activePlaceType==="temple" && city &&
      /^(?:its |what about |and |tell me about )?(?:the |its )?(?:history|architecture|festivals?|deity|rituals?|legend|timings?|इतिहास|पूजा|చరిత్ర|పూజ)[?.! ]*$/iu.test(question)) {
    identity = {name:session.activePlace,city};
  }
  if (!identity) return {localized:true, reply:choose(language,
    "Which place do you mean? Include its name and town, or open the exact temple in Temple Explorer.",
    "कृपया नाम और शहर बताएं या टेम्पल एक्सप्लोरर में सही मंदिर चुनें।",
    "పేరు, ఊరు చెప్పండి లేదా టెంపుల్ ఎక్స్‌ప్లోరర్‌లో సరైన ఆలయాన్ని ఎంచుకోండి.")};
  const result = await run(question,policyFor(identity,question,language)).catch(()=>null);
  requestSignal()?.throwIfAborted();
  if (result?.claims?.length) {
    session.activePlace = identity.name;
    session.activePlaceType = "temple";
    session.activePlaceId = identity.placeId || null;
    if (identity.city) session.conversationCity = identity.city;
  }
  return present(result,language);
}
module.exports = {isHeritageQuestion,policyFor,present,guideAnswer};
