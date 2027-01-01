"use strict";
// Public, synthetic questions only. Run manually with --live, no account or database.
const { research } = require("../services/researchService");
const cases = [
  ["Meenakshi Temple", "Madurai", "What is documented about the architecture?"],
  ["Virupaksha Temple", "Hampi", "Who is the presiding deity?"],
  ["Virupaksha Temple", "Madurai", "What is the temple history?"],
  ["Brihadisvara Temple", "Thanjavur", "Who built the temple?"],
];
async function main() {
  if (!process.argv.includes("--live")) throw Error("Pass --live for public research requests");
  for (const [entityName, city, question] of cases) {
    const result = await research(question,{entityName,location:{city},claimType:"historical"});
    console.log(JSON.stringify({entityName,city,status:result.status,claims:result.claims.length,
      passage:result.claims[0]?.text.slice(0,175),urls:result.sources.map(s=>s.url),
      rejections:[...new Set(result.verification.rejected.map(r=>r.reason))],
      errors:result.providerErrors.map(e=>e.code), ms:result.verification.durationMs}));
  }
}
main().catch(error => { console.error(error.name); process.exitCode=1; });
