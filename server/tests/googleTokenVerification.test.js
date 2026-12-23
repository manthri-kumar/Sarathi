const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const jwt = require("jsonwebtoken");
const { OAuth2Client } = require("google-auth-library");
const { verifyGoogleCredential, createGoogleChallenge, consumeGoogleChallenge } = require("../services/googleIdentityService");

process.env.JWT_SECRET = "test-only-challenge-secret";
process.env.GOOGLE_CLIENT_ID = "test-web-client";
const keys = crypto.generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const attacker = crypto.generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
client.getFederatedSignonCertsAsync = async () => ({ certs: { "test-key": keys.publicKey } });

function sign(nonce, overrides = {}, key = keys.privateKey) {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign({ sub: "subject", email: "test@gmail.com", email_verified: true, iss: "https://accounts.google.com", aud: process.env.GOOGLE_CLIENT_ID, iat: now - 10, exp: now + 300, nonce, ...overrides }, key, { algorithm: "RS256", keyid: "test-key" });
}

async function issueChallenge() {
  let record;
  const Challenge = {
    create: async (value) => { record = value; },
    findOneAndDelete: async (filter) => {
      if (!record || record.jti !== filter.jti || record.nonceHash !== filter.nonceHash || record.expiresAt <= new Date()) return null;
      const consumed = record;
      record = null;
      return consumed;
    },
  };
  return { ...await createGoogleChallenge({ Challenge }), Challenge };
}

test("verifies an RSA-signed ID token and rejects its replay", async () => {
  const { nonce, challenge, Challenge } = await issueChallenge();
  const credential = sign(nonce);
  const identity = await verifyGoogleCredential({ credential, challenge, client });
  assert.equal(identity.sub, "subject");
  await consumeGoogleChallenge({ identity, Challenge });
  await assert.rejects(() => consumeGoogleChallenge({ identity, Challenge }), { code: "GOOGLE_CREDENTIAL_INVALID", reason: "challenge_not_active" });
});

test("rejects forged, expired, wrong-audience, wrong-issuer and mismatched-nonce tokens", async () => {
  const { nonce, challenge } = await issueChallenge();
  const now = Math.floor(Date.now() / 1000);
  const cases = [
    [sign(nonce, {}, attacker.privateKey), "invalid_signature"],
    [sign(nonce, { iat: now - 600, exp: now - 1 }), "expired_token"],
    [sign(nonce, { aud: "another-client" }), "audience_mismatch"],
    [sign(nonce, { iss: "https://invalid.example" }), "issuer_mismatch"],
    [sign("different-nonce"), "nonce_mismatch"],
    ["opaque-access-token", "invalid_credential_format"],
  ];
  for (const [credential, reason] of cases) {
    await assert.rejects(() => verifyGoogleCredential({ credential, challenge, client }), { code: "GOOGLE_CREDENTIAL_INVALID", reason });
  }
});

test("rejects a legacy userinfo payload before calling Google", async () => {
  await assert.rejects(() => verifyGoogleCredential({ credential: undefined, challenge: undefined, client }), { code: "GOOGLE_CREDENTIAL_INVALID", reason: "missing_challenge" });
});
