"use strict";

// Only explicit calendar years in event sentences belong in a history timeline.
// Bare numbers in source prose often describe distances, counts or elevations.
const buildTimeline = (sections = []) => {
  const blob = sections.map((section) => `${section.heading || ""}\n${section.text || ""}`).join("\n");
  const events = [];
  const seenSentences = new Set();
  const yearRe = /\b(?:\d{4}|\d{3}\s*(?:CE|AD|BCE|BC))\b/gi;
  let match;
  while ((match = yearRe.exec(blob)) && events.length < 8) {
    const start = Math.max(blob.lastIndexOf(".", match.index - 1), blob.lastIndexOf("\n", match.index - 1)) + 1;
    const endAt = blob.indexOf(".", match.index);
    const end = endAt < 0 ? blob.length : endAt + 1;
    const sentence = blob.slice(start, end).replace(/\s+/g, " ").trim();
    if (sentence.length < 30 || seenSentences.has(sentence)) continue;
    if (!/\b(built|build|founded|established|restored|burned|burnt|renovated|constructed|consecrated|opened|repaired|damaged|expanded|enlarged|gave|entrusted|came under)\b/i.test(sentence)) continue;
    seenSentences.add(sentence);
    events.push({ title: match[0], description: sentence.slice(0, 200) });
  }
  return events.length ? events : null;
};

module.exports = { buildTimeline };
