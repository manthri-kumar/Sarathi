"use strict";

const axios = require("axios");

const publicBase = () => {
  const configured = String(process.env.PUBLIC_API_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/+$/, "");
  if (/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(configured)) return configured;
  return process.env.NODE_ENV === "production" ? null : "http://localhost:5000";
};

const photoProxyUrl = (reference, width = 600) => {
  const base = publicBase();
  if (!base || typeof reference !== "string" || reference.length < 10 || reference.length > 2000) return null;
  return `${base}/api/places/photo?ref=${encodeURIComponent(reference)}&width=${Math.min(1200, Math.max(100, Number(width) || 600))}`;
};

const getPlacePhoto = async (req, res) => {
  const reference = req.query.ref;
  const width = Number(req.query.width || 600);
  if (typeof reference !== "string" || reference.length < 10 || reference.length > 2000 || /[\x00-\x1f]/.test(reference) ||
    !Number.isInteger(width) || width < 100 || width > 1200) return res.status(400).end();
  const key = process.env.GOOGLE_PLACES_KEY || process.env.GOOGLE_API_KEY;
  if (!key) return res.status(503).end();
  try {
    const response = await axios.get("https://maps.googleapis.com/maps/api/place/photo", {
      params: { maxwidth: width, photoreference: reference, key }, responseType: "arraybuffer",
      timeout: 8000, maxRedirects: 2, maxContentLength: 3_000_000,
    });
    const contentType = String(response.headers["content-type"] || "");
    if (!/^image\/(?:jpeg|png|webp|gif|avif)(?:;|$)/i.test(contentType) || response.data.length > 3_000_000) return res.status(502).end();
    res.set("Content-Type", contentType);
    res.set("X-Content-Type-Options", "nosniff");
    res.set("Cache-Control", "public, max-age=3600");
    return res.status(200).send(response.data);
  } catch {
    return res.status(502).end();
  }
};

module.exports = { photoProxyUrl, getPlacePhoto };
