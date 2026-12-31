import { API_URL } from "../../config";

const root = API_URL + "/api/chat";

export const newId = () => {
  if (window.crypto.randomUUID) return window.crypto.randomUUID();
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(bytes, (value, index) =>
    ([4, 6, 8, 10].includes(index) ? "-" : "") + value.toString(16).padStart(2, "0")).join("");
};

export class ChatError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

const checkStatus = (response) => {
  if (response.ok) return;
  const messages = {
    401: "Your session has expired. Sign in again to continue.",
    403: "Please sign in again to continue.",
    409: "Your conversation changed elsewhere. Reload it to continue.",
    429: "Too many requests. Please wait a moment before retrying.",
    503: "Sarathi is temporarily unavailable. Try again shortly.",
  };
  throw new ChatError(messages[response.status] || "Could not complete that request. Please try again.", response.status);
};

const fetchChat = (url, { signal, method = "GET", payload, stream = false }) => {
  const token = localStorage.getItem("token");
  return fetch(url, {
    method, signal, cache: "no-store",
    headers: {
      ...(token && { Authorization: "Bearer " + token }),
      ...(payload && { "Content-Type": "application/json" }),
      ...(stream && { Accept: "application/x-ndjson" }),
    },
    body: payload ? JSON.stringify(payload) : undefined,
  });
};

export async function chatApi(path, options = {}) {
  const res = await fetchChat(root + path, options);
  checkStatus(res);
  return res.json();
}

// A network chunk can end halfway through a UTF-8 codepoint or contain several frames.
// Only a complete final frame commits a turn to the conversation.
export async function readReply(response, onDelta, signal) {
  checkStatus(response);
  if (!response.headers?.get("content-type")?.includes("application/x-ndjson")) return response.json();
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let pending = "";
  let received = 0;
  const interrupted = () => new ChatError("The response was interrupted. Please retry.");
  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (signal.aborted) break;
      received += value?.length || 0;
      if (received > 2_000_000) throw interrupted();
      pending += decoder.decode(value, { stream: !done });
      const frames = pending.split("\n");
      pending = done ? "" : frames.pop();
      for (const frame of frames) {
        if (!frame.trim()) continue;
        const event = JSON.parse(frame);
        if (!event || event.error) throw interrupted();
        if (event.done === true && event.response) return event.response;
        if (typeof event.delta !== "string") throw interrupted();
        if (event.delta) onDelta(event.delta);
      }
      if (done) break;
    }
    throw interrupted();
  } finally {
    reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function requestReply(payload, temple, signal, onDelta) {
  const response = await fetchChat(temple ? API_URL + "/api/temples/chat" : root,
    { method: "POST", signal, payload, stream: true });
  return readReply(response, onDelta, signal);
}
