const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");

process.env.JWT_SECRET = "test-only-session-secret";
process.env.GOOGLE_CLIENT_ID = "test-web-client";
delete process.env.BREVO_API_KEY;
delete process.env.SENDER_EMAIL;
const originalError = console.error;
console.error = () => {};
const { googleChallenge, googleLogin } = require("../controllers/authController");
console.error = originalError;
const User = require("../models/User");
const Challenge = require("../models/GoogleAuthChallenge");
const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });

function response() {
  return {
    statusCode: 200,
    headers: {},
    set(name, value) { this.headers[name] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

test("creates a new Google account, signs in an existing account, and rejects replay", async () => {
  const challenges = new Map();
  const users = [];
  const originals = {
    certs: OAuth2Client.prototype.getFederatedSignonCertsAsync,
    createChallenge: Challenge.create,
    consumeChallenge: Challenge.findOneAndDelete,
    findOne: User.findOne,
    create: User.create,
  };
  OAuth2Client.prototype.getFederatedSignonCertsAsync = async () => ({ certs: { "test-key": keys.publicKey } });
  Challenge.create = async (record) => { challenges.set(record.jti, record); };
  Challenge.findOneAndDelete = async (filter) => {
    const record = challenges.get(filter.jti);
    if (!record || record.nonceHash !== filter.nonceHash || record.expiresAt <= new Date()) return null;
    challenges.delete(filter.jti);
    return record;
  };
  User.findOne = async (filter) => users.find((user) =>
    (filter.googleSub ? user.googleSub === filter.googleSub : user.email === filter.email) &&
    (!filter._id || user._id !== filter._id.$ne)) || null;
  User.create = async (value) => {
    const user = { ...value, _id: `user-${users.length + 1}` };
    users.push(user);
    return user;
  };
  const warn = console.warn;
  console.warn = () => {};
  try {
    const login = async () => {
      const issued = response();
      await googleChallenge({}, issued);
      assert.equal(issued.statusCode, 200);
      assert.equal(issued.headers["Cache-Control"], "no-store");
      const now = Math.floor(Date.now() / 1000);
      const credential = jwt.sign({ sub: "google-sub", email: "test@gmail.com", email_verified: true, iss: "https://accounts.google.com", aud: process.env.GOOGLE_CLIENT_ID, iat: now, exp: now + 300, nonce: issued.body.nonce }, keys.privateKey, { algorithm: "RS256", keyid: "test-key" });
      const request = { body: { credential, challenge: issued.body.challenge } };
      const result = response();
      await googleLogin(request, result);
      assert.equal(result.headers["Cache-Control"], "no-store");
      return { request, result };
    };
    const first = await login();
    assert.equal(first.result.statusCode, 200);
    assert.equal(jwt.verify(first.result.body.token, process.env.JWT_SECRET, { algorithms: ["HS256"] }).id, "user-1");
    const second = await login();
    assert.equal(second.result.statusCode, 200);
    assert.equal(second.result.body.user._id, "user-1");
    assert.equal(users.length, 1);
    const replay = response();
    await googleLogin(first.request, replay);
    assert.equal(replay.statusCode, 401);
    assert.equal(replay.body.code, "GOOGLE_CREDENTIAL_INVALID");
  } finally {
    OAuth2Client.prototype.getFederatedSignonCertsAsync = originals.certs;
    Challenge.create = originals.createChallenge;
    Challenge.findOneAndDelete = originals.consumeChallenge;
    User.findOne = originals.findOne;
    User.create = originals.create;
    console.warn = warn;
  }
});
