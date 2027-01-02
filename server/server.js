"use strict";

const dns = require("dns");
dns.setDefaultResultOrder("ipv4first");

// Load environment variables FIRST
const dotenv = require("dotenv");
dotenv.config();

const express = require("express");
const cors = require("cors");

const connectDB = require("./config/db");

// Routes — load these only AFTER dotenv.config()
const authRoutes = require("./routes/authRoutes");
const placesRoutes = require("./routes/placesRoutes");
const itineraryRoutes = require("./routes/itineraryRoutes");
const templeRoutes = require("./routes/templeRoutes");
const chatRoutes = require("./routes/chat");
const tripRoutes = require("./routes/triproutes");
const savedRoutes = require("./routes/savedRoutes");
const tripPlannerRoutes = require("./routes/tripPlanner");
const pricingRoutes = require("./routes/pricing");
const dayPlannerRoutes = require("./routes/dayPlannerRoutes");
const recommendationRoutes = require("./routes/recommendationRoutes");
const geocodeRoutes = require("./routes/geocode");
const foodRoutes = require("./routes/foodRoutes");
const researchRoutes = require("./routes/researchRoutes");
const healthRoutes = require("./routes/health");

connectDB();

const app = express();

const allowedOrigins = new Set([
  "https://sarathi-xi.vercel.app",
  ...(process.env.FRONTEND_URL || "").split(",").map((origin) => origin.trim()).filter(Boolean),
  ...(process.env.NODE_ENV === "production" ? [] : ["http://localhost:3000", "http://127.0.0.1:3000"]),
]);
app.use(cors({ exposedHeaders: ["Retry-After"], origin(origin, callback) {
  if (!origin || allowedOrigins.has(origin)) return callback(null, true);
  return callback(null, false);
} }));
app.disable("x-powered-by");
app.use((req,res,next)=>{
  res.set({"X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer",
    "Content-Security-Policy":"default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    "X-Frame-Options":"DENY"});
  if (req.headers.authorization || req.path.startsWith("/api/auth/")) res.set("Cache-Control","private, no-store");
  next();
});
app.use(express.json());
app.use(require("./services/productSignals").recordOutcome);
app.use("/api/feedback",require("./routes/feedback"));

app.use(healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/places", placesRoutes);
app.use("/api/itinerary", itineraryRoutes);
app.use("/api/temples", templeRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/trips", tripRoutes);
app.use("/api/saved", savedRoutes);
app.use("/api/trip-planner", tripPlannerRoutes);
app.use("/api/pricing", pricingRoutes);
app.use("/api/day-planner", dayPlannerRoutes);
app.use("/api/recommendations", recommendationRoutes);
app.use("/api/geocode", geocodeRoutes);
app.use("/api/food", foodRoutes);
app.use("/api/research", researchRoutes);

app.get("/", (_req, res) => {
  res.send("Sarathi API Running 🚀");
});

app.use((error,req,res,next)=>{
  if (res.headersSent) return next(error);
  const status = error.status === 413 ? 413 : error.status === 400 ? 400 : 500;
  console.error("[request]", status, error.name);
  res.status(status).json({error:status===500?"Request failed. Please retry.":"Invalid request."});
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
