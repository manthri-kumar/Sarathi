"use strict";

const TEMPLE_WORD = /\b(temples?|mandir|kovil|gudi|devasthanam)\b/i;
const GENERIC = new Set(["temple", "temples", "sree", "sri", "shree", "shri", "swamy", "swami", "mandir", "kovil", "gudi", "devasthanam", "the"]);
const words = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter((word) => word && !GENERIC.has(word));

const isNamedTempleQuery = (query) => TEMPLE_WORD.test(query) && !/^temples?\s+(in|near|around)\b/i.test(String(query).trim());

const matchesNamedTemple = (query, name) => {
  if (!isNamedTempleQuery(query)) return true;
  const requested = words(query);
  const found = new Set(words(name));
  return requested.length > 0 && requested.every((word) => found.has(word));
};

module.exports = { isNamedTempleQuery, matchesNamedTemple };
