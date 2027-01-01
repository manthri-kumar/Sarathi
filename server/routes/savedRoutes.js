// routes/savedRoutes.js

const express = require("express");
const router = express.Router();

const SavedTrip = require("../models/SavedTrip");
const auth = require("../middleware/authMiddleware");

const { storedPlan, getOwnedPlan } = require("../services/itinerary/StoredPlan");

router.get("/:id", auth, getOwnedPlan(SavedTrip));
router.put("/:id", auth, async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.status(400).json({ error: "Invalid draft identifier" });
  const { templateName, destination, places, travellers, startDate, endDate, itinerary, budget } = req.body || {};
  if (typeof templateName !== "string" || !templateName.trim() || templateName.length > 180 ||
      !Array.isArray(places) || places.length < 1 || places.length > 12 ||
      !Number.isInteger(travellers) || travellers < 1 || travellers > 50 ||
      (startDate && endDate && startDate > endDate)) {
    return res.status(400).json({ error: "Check draft details" });
  }
  const updated = await SavedTrip.findOneAndUpdate({ _id: req.params.id, userId: req.user.id }, {
    $set: { templateName, destination, places: storedPlan(places), travellers, startDate, endDate, itinerary: storedPlan(itinerary), budget },
  }, { new: true, runValidators: true });
  if (!updated) return res.status(404).json({ error: "Draft not found" });
  return res.json(updated);
});

/* =========================
   SAVE TRIP
   POST /api/saved
========================= */
router.post("/", auth, async (req, res) => {
  try {
    const { name, templateName, destination, places, travellers, startDate, endDate, itinerary, budget, note, notes, image, date, time } = req.body || {};
    const canonicalName = templateName || name || destination || "Untitled Trip";

    if ([canonicalName,destination,startDate,endDate,date].some(v => v!=null && (typeof v!=="string" || v.length>180)) ||
        (places!=null && (!Array.isArray(places) || places.length>50))) {
      return res.status(400).json({error:"Invalid draft fields"});
    }
    /* Prevent Duplicate */
    const exists =
      await SavedTrip.findOne({
        userId: req.user.id,
        templateName: canonicalName,
        destination: destination || null,
        startDate: startDate || date || null,
        endDate: endDate || null
      });

    if (exists) {
      return res.status(400).json({
        message:
          "Trip already saved"
      });
    }

    const trip =
      await SavedTrip.create({
        userId: req.user.id,
        templateName: canonicalName,
        destination: destination || null,
        places: Array.isArray(places) ? storedPlan(places) : [],
        travellers: travellers ?? null,
        startDate: startDate || date || null,
        endDate: endDate || null,
        itinerary: storedPlan(itinerary),
        notes: notes ?? note ?? "",
        image,
        budget
      });

    res.status(201).json(trip);
  } catch (error) {
    console.error("[POST /api/saved] error:", error.name);
    res.status(500).json({
      message:
        "Failed to save trip"
    });
  }
});

/* =========================
   GET USER SAVED TRIPS
   GET /api/saved
========================= */
router.get("/", auth, async (req, res) => {
  try {
    const trips =
      await SavedTrip.find({
        userId: req.user.id
      }).sort({
        createdAt: -1
      });

    res.json(trips.map(t => storedPlan(t)));
  } catch (error) {
    console.error("[GET /api/saved] error:", error.name);
    res.status(500).json({
      message:
        "Failed to fetch saved trips"
    });
  }
});

/* =========================
   DELETE SAVED TRIP
   DELETE /api/saved/:id
========================= */
router.delete("/:id", auth, async (req, res) => {
  try {
    await SavedTrip.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id
    });

    res.json({
      message:
        "Saved trip removed"
    });
  } catch (error) {
    console.error("[DELETE /api/saved/:id] error:", error.name);
    res.status(500).json({
      message:
        "Delete failed"
    });
  }
});

module.exports = router;
