const test = require("node:test");
const assert = require("node:assert/strict");

// Keep route introspection isolated from any machine-provided email settings;
// requiring the controller must not trigger a real provider account check.
const previousBrevoKey = process.env.BREVO_API_KEY;
const previousSender = process.env.SENDER_EMAIL;
delete process.env.BREVO_API_KEY;
delete process.env.SENDER_EMAIL;
const previousConsoleError = console.error;
console.error = () => {};
const router = require("../routes/authRoutes");
console.error = previousConsoleError;
if (previousBrevoKey !== undefined) process.env.BREVO_API_KEY = previousBrevoKey;
if (previousSender !== undefined) process.env.SENDER_EMAIL = previousSender;

const routes = router.stack.filter((layer) => layer.route).map((layer) => layer.route);

test("signup is available only through the OTP flow", () => {
  assert.equal(routes.some((route) => route.path === "/signup" && route.methods.post), false);
  assert.equal(routes.some((route) => route.path === "/send-otp" && route.methods.post), true);
  assert.equal(routes.some((route) => route.path === "/verify-otp" && route.methods.post), true);
});

test("login route includes a rate-limit middleware", () => {
  const loginRoute = routes.find((route) => route.path === "/login" && route.methods.post);
  assert.ok(loginRoute);
  assert.equal(loginRoute.stack.length, 2);
});
