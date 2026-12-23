const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");

// Controller dependencies construct provider clients at import time; this
// placeholder is never used for a request.
process.env.GROQ_API_KEY = "test-only-placeholder";

test("importing the temple controller does not call Google Places", () => {
  const originalGet = axios.get;
  let calls = 0;
  axios.get = async () => {
    calls += 1;
    throw new Error("unexpected provider call during import");
  };

  try {
    delete require.cache[require.resolve("../controllers/templeController")];
    require("../controllers/templeController");
  } finally {
    axios.get = originalGet;
  }

  assert.equal(calls, 0);
});
