"use strict";

const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

// Liveness: confirms the HTTP process is responding without calling providers.
router.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});

// Readiness: Render can use this path to avoid routing traffic before MongoDB
// is connected. Optional AI and travel providers do not gate API readiness.
router.get("/ready", (_req, res) => {
  const databaseReady = mongoose.connection.readyState === 1;
  return res.status(databaseReady ? 200 : 503).json({
    status: databaseReady ? "ready" : "not_ready",
    checks: { database: databaseReady ? "connected" : "disconnected" },
  });
});

module.exports = router;
