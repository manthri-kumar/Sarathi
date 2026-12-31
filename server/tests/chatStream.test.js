"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { EventEmitter, once } = require("node:events");
const { chatRequestContext, setChatLanguage, setChatStream } = require("../services/ChatRequestContext");
const { sanitizeGuideReply } = require("../services/ChatReply");
const { askAIWithContext, answerAboutActivePlace } = require("../services/ContextService");
const { askTravelGuide } = require("../services/ConversationService");
const askGroq = require("../services/groqService");

// Exercise the installed SDK over a real loopback SSE connection. No external
// API, account, chat history or provider credentials are used.
let respond;
const server = http.createServer(async (req, res) => {
  let raw = "";
  for await (const chunk of req) raw += chunk;
  respond(JSON.parse(raw), res);
});
test.before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.GROQ_API_KEY = "local-test";
  process.env.GROQ_BASE_URL = "http://127.0.0.1:" + server.address().port;
});
test.after(() => {
  server.closeAllConnections();
  server.close();
});

const frame = (content, finish_reason = null) =>
  "data: " + JSON.stringify({ choices: [{ delta: { content }, finish_reason }] }) + "\n\n";
const end = (res, content = "") => res.end(frame(content, "stop") + "data: [DONE]\n\n");
const request = (run, onDelta, language = "en", res = new EventEmitter()) =>
  chatRequestContext({}, res, () => {
    setChatStream(onDelta);
    setChatLanguage(language);
    return run();
  });

test("validated prose arrives before the provider finishes, internal prompts stay private", { timeout: 5000 }, async () => {
  const requests = [];
  const deltas = [];
  let stream;
  respond = (body, res) => {
    requests.push(body);
    if (!body.stream) {
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ choices: [{ message: { content: '{"internal":true}' } }] }));
    }
    stream = res;
    res.setHeader("Content-Type", "text/event-stream");
    res.write(frame("కొచ్చి నుంచి ప్రయాణం ప్రారంభించండి.\nA room is ₹"));
  };
  const result = await request(async () => {
    await askGroq("Extract JSON.", { jsonMode: true });
    return askAIWithContext({ trip: {
      source: "Kochi", destination: "Alappuzha", startDate: "2030-02-01",
      preferences: { diet: "vegetarian" }, transport: "train", hotelType: "budget",
    } }, "Tell me more");
  }, (delta) => {
    deltas.push(delta);
    // The fixture withholds the final chunk until it sees the first safe
    // browser-bound delta, so whole-response buffering would deadlock.
    if (deltas.length === 1) end(stream, "500.\nRooms are available.\nఉదయం బీచ్ చూడండి.");
  }, "te");
  assert.equal(requests.length, 2);
  assert.equal(requests[0].stream, undefined);
  assert.equal(requests[1].stream, true);
  assert.match(requests[1].messages[0].content, /Telugu/);
  for (const value of ["Kochi", "Alappuzha", "2030-02-01", "vegetarian", "train", "budget"]) {
    assert.ok(requests[1].messages[1].content.includes(value));
  }
  assert.equal(deltas[0], "కొచ్చి నుంచి ప్రయాణం ప్రారంభించండి.");
  assert.equal(deltas.join(""), result);
  assert.match(result, /బీచ్/);
  assert.match(result, /ధరలను/);
  assert.doesNotMatch(result, /internal|available|₹|500/);
});

test("disconnect aborts a waiting upstream stream with no further deltas or retries", { timeout: 5000 }, async () => {
  const downstream = new EventEmitter();
  let attempts = 0;
  let closed;
  respond = (body, res) => {
    attempts++;
    closed = once(res, "close");
    res.setHeader("Content-Type", "text/event-stream");
    res.write(frame("The temple is in Kerala.\n"));
  };
  const result = request(() => answerAboutActivePlace({ activePlace: "Test temple" }, "What is its history?"),
    () => downstream.emit("close"), "en", downstream);
  await assert.rejects(result, { name: "AbortError" });
  await closed;
  assert.equal(attempts, 1);
});

test("a truncated guide stream never falls back over delivered text", { timeout: 5000 }, async () => {
  let attempts = 0;
  respond = (body, res) => {
    attempts++;
    res.setHeader("Content-Type", "text/event-stream");
    res.end(frame("Walk through Fort Kochi.\nIncomplete fragment"));
  };
  const deltas = [];
  await assert.rejects(request(() => askTravelGuide("city", "Kochi", "Kochi"), delta => deltas.push(delta)),
    { code: "CHAT_STREAM_INTERRUPTED" });
  assert.equal(attempts, 1);
  assert.deepEqual(deltas, ["Walk through Fort Kochi."]);
});

test("plain responses retain language and apply the same price guard", async () => {
  const input = "संग्रहालय देखें।\nटिकट २५० रुपये का है।\nहोटल में कमरे उपलब्ध हैं।\nThe bus fare is\n1800";
  let prompt;
  respond = (body, res) => {
    prompt = body.messages[1].content;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content: input } }] }));
  };
  const result = await request(() => askTravelGuide("city", "Hindi", "Kochi",
    { trip: { preferences: { diet: "vegetarian" } } }), null, "hi");
  assert.match(prompt, /vegetarian/);
  assert.equal(result, sanitizeGuideReply(input, "hi"));
  assert.match(result, /संग्रहालय/);
  assert.match(result, /मौजूदा कीमतों/);
  assert.doesNotMatch(result, /२५०|1800|कमरे उपलब्ध/);
});

test("rate limits stop model fallback and preserve a retryable transport error", async () => {
  let attempts = 0;
  respond = (body, res) => {
    attempts++;
    res.writeHead(429, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { code: "rate_limit_exceeded" } }));
  };
  await assert.rejects(request(() => askAIWithContext({}, "Packing tips"), () => assert.fail()),
    { status: 429 });
  assert.equal(attempts, 1);
});
