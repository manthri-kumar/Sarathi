"use strict";

// Curated public source pointers. These are lookup hints, never evidence by themselves.
const entries = [
  { names: ["Guruvayur Temple", "Guruvayoor Temple", "Guruvayoor Sree Krishna Temple", "Guruvayur Sree Krishna Temple", "Guruvayoor Sree Krishna Swamy Temple"],
    locality: /guruvayur|guruvayoor|thrissur/i, url: "https://www.keralatourism.org/destination/guruvayoor/74/" },
  { names: ["Sri Meenakshi Sundareswarar Temple", "Meenakshi Amman Temple", "Arulmigu Meenakshi Sundareswarar Temple", "Meenakshi Temple"],
    locality: /madurai/i, url: "https://madurai.nic.in/tourist-place/sri-meenakshi-sundareswarar-temple/" },
  { names: ["Sri Vari Temple", "Sri Venkateswara Swamy Temple", "Venkateswara Temple", "Tirumala Tirupati Devasthanams"],
    locality: /tirumala/i, url: "https://tirupati.ap.gov.in/tourist-place/sri-vari-temple-tirumala/" },
  { names: ["Virupaksha Temple", "Sri Virupaksha Temple", "Virupaksha Temple Hampi"],
    locality: /hampi/i, url: "https://vijayanagara.nic.in/en/tourist-place/virupaksha-temple/" },
  { names: ["Shree Jagannath Temple", "Jagannath Puri Temple", "Jagannath Temple", "Shree Jagannatha Temple"],
    locality: /\bpuri\b/i, url: "https://puri.odisha.gov.in/en/tourism/tourist-places/shree-jagannath-temple" },
  { names: ["Big Brihadeeshwara Temple", "Brihadisvara Temple", "Brihadeeswarar Temple", "Brihadeeshwara Temple"],
    locality: /thanjavur|tanjore/i, url: "https://thanjavur.nic.in/tourist-place/big-brihadeeshwara-temple/" },
];
const key = text => String(text || "").toLowerCase().replace(/\b(?:sri|shri|sree|shree)\b/g, "").replace(/[^a-z]/g, "");

function catalogPolicy(policy) {
  const loc = policy.location || {};
  const match = entries.find(entry => entry.locality.test([loc.city, loc.address].join(" ")) &&
    entry.names.some(name => key(name) === key(policy.entityName)));
  if (!match) return policy;
  return { ...policy, aliases: match.names, catalogUrl: match.url };
}
module.exports = { catalogPolicy };
