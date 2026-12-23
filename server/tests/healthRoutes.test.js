const test = require("node:test");
const assert = require("node:assert/strict");
const router = require("../routes/health");

function invoke(path) {
  const layer = router.stack.find((item) => item.route?.path === path);
  assert.ok(layer, `expected route ${path} to be registered`);
  let statusCode = 200;
  let body;
  const res = {
    status(code) { statusCode = code; return this; },
    json(value) { body = value; return this; },
  };
  layer.route.stack[0].handle({}, res);
  return { statusCode, body };
}

test("health endpoint confirms the HTTP process is alive", () => {
  const result = invoke("/health");
  assert.equal(result.statusCode, 200);
  assert.deepEqual(result.body, { status: "ok" });
});

test("readiness endpoint reports database connection state", () => {
  const result = invoke("/ready");
  assert.equal(result.statusCode, result.body.status === "ready" ? 200 : 503);
  assert.equal(result.body.checks.database, result.body.status === "ready" ? "connected" : "disconnected");
});
