"use strict";

function journeyState(input, old, now = new Date()) {
  const { visited, expenses, memory, complete, revision } = input || {};
  if (typeof complete !== "boolean" || !Number.isSafeInteger(revision) || revision < 0 ||
      typeof memory !== "string" || memory.length > 1500 ||
      !Array.isArray(visited) || visited.length > 150 ||
      !Array.isArray(expenses) || expenses.length > 100) throw new RangeError();
  const label = (s, max) => {
    if (typeof s !== "string" || !s.trim() || s.length > max || /[\u0000-\u001f]/.test(s)) throw new RangeError();
    return s.trim();
  };
  return {
    revision: revision + 1,
    completedAt: complete ? old?.completedAt || now.toISOString() : null,
    memory: memory.trim(),
    visited: [...new Set(visited.map(id => label(id, 300)))],
    expenses: expenses.map(e => {
      if (!Number.isSafeInteger(e?.paise) || e.paise < 1 || e.paise > 1000000000) throw new RangeError();
      return { label: label(e.label, 60), paise: e.paise };
    })
  };
}

function mountJourney(router, auth, Trip) {
  if (process.env.PRIVATE_JOURNEYS !== "true") return;
  router.get("/passport/list", auth, async (req, res, next) => {
    try {
      res.set("Cache-Control", "private, no-store");
      const list = await Trip.find({ userId: req.user.id, "journey.completedAt": { $type: "string" } })
        .select("destination name journey.completedAt").sort({ "journey.completedAt": -1 }).limit(100).lean();
      res.json(list.map(t => ({ id: t._id, title: t.destination || t.name, confirmed: t.journey.completedAt })));
    } catch (err) { next(err); }
  });
  router.route("/:id/journey").all(auth, async (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) return res.sendStatus(400);
    const owner = { _id: req.params.id, userId: req.user.id };
    try {
      const doc = await Trip.findOne(owner).select("journey").lean();
      if (!doc) return res.sendStatus(404);
      if (req.method === "GET") return res.json(doc.journey || { revision: 0, visited: [], expenses: [], memory: "", completedAt: null });
      if (req.method !== "PUT") return res.sendStatus(405);
      const state = journeyState(req.body, doc.journey);
      const revision = doc.journey?.revision ?? 0;
      if (req.body.revision !== revision) return res.sendStatus(409);
      const result = await Trip.updateOne({ ...owner, "journey.revision": revision || { $exists: false } }, { $set: { journey: state } });
      return result.matchedCount ? res.json(state) : res.sendStatus(409);
    } catch (err) {
      if (err instanceof RangeError) return res.sendStatus(400);
      next(err);
    }
  });
}

module.exports = { mountJourney, journeyState };
