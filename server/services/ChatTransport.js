"use strict";

const { setChatStream, requestSignal } = require("./ChatRequestContext");

// Existing clients and deterministic cards can keep consuming ordinary JSON.
// Commit streaming headers only after the first validated provider fragment.
function chatTransport(req, res) {
  let streaming = false;
  const frame = (data) => JSON.stringify(data) + "\n";
  if (req.get?.("accept")?.includes("application/x-ndjson")) {
    setChatStream((delta) => {
      requestSignal()?.throwIfAborted();
      if (!delta || res.destroyed || res.writableEnded) return;
      if (!streaming) {
        res.set({
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-store, no-transform",
          "X-Accel-Buffering": "no",
        });
        streaming = true;
      }
      res.write(frame({ delta }));
    });
  }
  return {
    get started() { return streaming; },
    send(response) {
      if (res.destroyed || res.writableEnded) return;
      return streaming ? res.end(frame({ done: true, response })) : res.json(response);
    },
    error(status, error) {
      if (res.destroyed || res.writableEnded) return;
      return streaming ? res.end(frame({ error, status })) : res.status(status).json({ error });
    },
  };
}

module.exports = chatTransport;
