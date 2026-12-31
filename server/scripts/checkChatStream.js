"use strict";

// Explicit manual test. One SDK request to Groq, using synthetic travel data.
// No database, application boot or real conversations are involved.
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { parse } = require("dotenv");
const { chatRequestContext, setChatStream, setChatLanguage } = require("../services/ChatRequestContext");

async function check() {
  if (process.argv[2] !== "--live") throw new Error("Pass --live to make a provider call");
  const key = process.env.GROQ_API_KEY || parse(readFileSync(path.join(__dirname, "../.env"))).GROQ_API_KEY;
  if (!key) throw Object.assign(new Error("Missing key"), { code: "NO_KEY" });
  process.env.GROQ_API_KEY = key;
  process.env.GROQ_BASE_URL = "https://api.groq.com";
  process.env.GROQ_LOG = "off";
  const askGroq = require("../services/groqService");
  await chatRequestContext({}, new EventEmitter(), async () => {
    const started = Date.now();
    const chunks = [];
    setChatLanguage("en");
    setChatStream(text => chunks.push({ ms: Date.now() - started, text }));
    const reply = await askGroq(
      "Give three short practical packing tips for a trip to Kochi in the monsoon. Put each tip on its own line.",
      { chatReply: true, maxTokens: 450, model: "openai/gpt-oss-20b" }
    );
    const consistent = chunks.map(chunk => chunk.text).join("") === reply;
    console.log({ chunks: chunks.length, firstMs: chunks[0]?.ms, totalMs: Date.now() - started, consistent });
    if (!consistent || chunks.length < 2) process.exitCode = 1;
  });
}
check().catch(error => {
  console.error("Groq streaming check failed", { status: error.status, code: error.code || error.cause?.code });
  process.exitCode = 1;
});
