const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const User = require("../models/User");

const previousBrevoKey = process.env.BREVO_API_KEY;
const previousSender = process.env.SENDER_EMAIL;
delete process.env.BREVO_API_KEY;
delete process.env.SENDER_EMAIL;
const previousConsoleError = console.error;
console.error = () => {};
const { login } = require("../controllers/authController");
console.error = previousConsoleError;
if (previousBrevoKey !== undefined) process.env.BREVO_API_KEY = previousBrevoKey;
if (previousSender !== undefined) process.env.SENDER_EMAIL = previousSender;

async function runLogin(user) {
  const original = User.findOne;
  User.findOne = async () => user;
  let statusCode;
  let body;
  const res = {
    status(code) { statusCode = code; return this; },
    json(value) { body = value; return this; },
  };
  try {
    await login({ body: { email: "person@example.com", password: "wrong-password" } }, res);
  } finally {
    User.findOne = original;
  }
  return { statusCode, body };
}

test("unknown email and incorrect password return the same public error", async () => {
  const passwordHash = await bcrypt.hash("correct-password", 4);
  const unknownEmail = await runLogin(null);
  const incorrectPassword = await runLogin({ _id: "user-1", password: passwordHash });

  assert.equal(unknownEmail.statusCode, 400);
  assert.deepEqual(incorrectPassword, unknownEmail);
  assert.deepEqual(unknownEmail.body, { message: "Invalid credentials" });
});
