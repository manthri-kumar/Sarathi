"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const axios = require("axios");
const { photoProxyUrl, getPlacePhoto } = require("../services/placePhotoService");

test("photo URLs never expose the Places credential", () => {
  const old = { base: process.env.PUBLIC_API_URL, render: process.env.RENDER_EXTERNAL_URL,
    key: process.env.GOOGLE_PLACES_KEY, mode: process.env.NODE_ENV };
  try {
    process.env.PUBLIC_API_URL = "https://api.example.org";
    process.env.GOOGLE_PLACES_KEY = "private-test-key";
    process.env.NODE_ENV = "production";
    const url = photoProxyUrl("valid-photo-reference", 800);
    assert.match(url, /^https:\/\/api\.example\.org\/api\/places\/photo\?/);
    assert.doesNotMatch(url, /private-test-key|maps\.googleapis/);
    delete process.env.PUBLIC_API_URL;
    process.env.RENDER_EXTERNAL_URL = "https://render-photo.example.org";
    assert.match(photoProxyUrl("valid-photo-reference"), /^https:\/\/render-photo\.example\.org\//);
    delete process.env.RENDER_EXTERNAL_URL;
    assert.equal(photoProxyUrl("valid-photo-reference"), null);
  } finally {
    for (const [name, value] of Object.entries({ PUBLIC_API_URL: old.base, RENDER_EXTERNAL_URL: old.render,
      GOOGLE_PLACES_KEY: old.key, NODE_ENV: old.mode })) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

test("photo endpoint rejects invalid references before provider calls", async () => {
  const oldGet = axios.get;
  let called = false;
  axios.get = async () => { called = true; };
  const res = { status(code) { this.code = code; return this; }, end() { return this; } };
  try {
    await getPlacePhoto({ query: { ref: "bad", width: "800" } }, res);
    assert.equal(res.code, 400);
    assert.equal(called, false);
  } finally { axios.get = oldGet; }
});
