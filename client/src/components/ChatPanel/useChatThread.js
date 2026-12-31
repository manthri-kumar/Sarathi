import { useCallback, useEffect, useRef, useState } from "react";
import { assistantMessage, hydrate } from "./chatMessages";
import { ChatError, chatApi, newId, requestReply } from "./chatTransport";

const greeting = (name) => ({
  id: newId(), sender: "bot", welcome: true,
  text: name ? "Namaste 🙏 I'm your spiritual guide for " + name + ".\n\nAsk about history, rituals, darshan timings or how to reach here."
    : "Hi 👋 I'm Sarathi AI. Ask me anything about your next trip.",
});

const startRequest = (active, onTimeout) => {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    if (active.current !== controller) return;
    active.current = null;
    controller.abort();
    onTimeout();
  }, 60000);
  controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  active.current = controller;
  return controller;
};

const release = ref => {
  const controller = ref.current;
  ref.current = null;
  controller?.abort();
};

function requestBody(text, temple, revision, replaceTurnId, language) {
  if (temple) return {
    message: text, language, templeName: temple.name, placeId: temple.placeId || temple.id || null,
    address: temple.address || "", lat: temple.lat ?? null, lng: temple.lng ?? null,
    rating: temple.rating || null, openNow: temple.openNow ?? null,
    deity: temple.deity || null, enriched: temple.enriched || null,
  };
  return {
    message: text, requestId: newId(), revision, replaceTurnId,
    lat: localStorage.getItem("lat"), lng: localStorage.getItem("lng"), city: localStorage.getItem("city"),
  };
}

export function useChatThread(temple) {
  const [messages, setMessages] = useState(() => [greeting(temple?.name)]);
  const [pending, setPending] = useState(null);
  const [failed, setFailed] = useState(null);
  const [loading, setLoading] = useState(!temple);
  const [historyError, setHistoryError] = useState("");
  const [conversations, setConversations] = useState(null);
  const [needsReload, setNeedsReload] = useState(false);
  const [instance, setInstance] = useState(0);
  const active = useRef(null);
  const revision = useRef();
  const language = useRef();
  const templeName = temple?.name;

  // History switches, feedback and sends share a lock so stale replies cannot
  // apply to another conversation. Cleanup also covers StrictMode remounts.
  const run = useCallback(async (fn, requiresThread = false) => {
    if (active.current) return;
    setLoading(true);
    setHistoryError("");
    const fail = (message) => {
      if (requiresThread) setNeedsReload(true);
      setHistoryError(message);
    };
    const controller = startRequest(active, () => {
      fail("The request timed out. Please try again.");
      setLoading(false);
    });
    try {
      const apply = await fn(controller.signal);
      if (!controller.signal.aborted) apply();
    } catch (error) {
      if (!controller.signal.aborted) fail(error instanceof ChatError ? error.message : "Could not load your conversation. Please try again.");
    } finally {
      if (active.current === controller) {
        release(active);
        setLoading(false);
      }
    }
  }, []);

  const switchThread = useCallback((operation, id) => run(async signal => {
    let data;
    if (templeName) data = { history: [] };
    else if (operation === "new") data = await chatApi("/reset", { method: "POST", signal, payload: { revision: revision.current } });
    else if (operation === "resume") {
      data = await chatApi("/conversations/" + encodeURIComponent(id) + "/resume", {
        method: "POST", signal, payload: { revision: revision.current },
      });
    } else data = await chatApi("/session/me", { signal });
    const next = hydrate(data.history);
    return () => {
      revision.current = data.revision;
      language.current = data.language;
      setMessages(next.length ? next : [greeting(templeName)]);
      setFailed(null);
      setConversations(null);
      setNeedsReload(false);
      setInstance(n => n + 1);
    };
  }, true), [run, templeName]);

  useEffect(() => {
    if (!templeName) switchThread("load");
    return () => release(active);
  }, [switchThread, templeName]);

  const toggleHistory = () => {
    if (conversations) {
      setConversations(null);
      setHistoryError("");
      return;
    }
    run(async signal => {
      const data = await chatApi("/conversations", { signal });
      return () => setConversations(data.conversations.filter(item => typeof item?.id === "string" && typeof item.title === "string"));
    });
  };

  const changeArchive = (id, title) => run(async signal => {
    const rename = title !== undefined;
    await chatApi("/conversations/" + encodeURIComponent(id), {
      method: rename ? "PATCH" : "DELETE", payload: rename ? { title } : undefined, signal,
    });
    return () => setConversations(items => rename
      ? items.map(item => item.id === id ? { ...item, title } : item)
      : items.filter(item => item.id !== id));
  });

  const feedback = (turnId, value) => run(async signal => {
    await chatApi("/feedback", { method: "POST", payload: { turnId, feedback: value }, signal });
    return () => setMessages(items => items.map(item =>
      item.turnId === turnId && item.sender === "bot" ? { ...item, feedback: value } : item));
  });

  const send = async (text, replaceTurnId, retry) => {
    if (active.current || needsReload || !text.trim() || text.length > 2000) return;
    const payload = retry || requestBody(text.trim(), temple, revision.current, replaceTurnId, language.current);
    const index = replaceTurnId ? messages.findIndex(m => m.turnId === replaceTurnId && m.sender === "user") : messages.length;
    if (index < 0) return;
    const question = { id: newId(), text: payload.message, sender: "user" };
    const turn = { payload, question, index, text: "" };
    setFailed(null);
    setHistoryError("");
    setPending(turn);
    const fail = (message) => {
      setFailed({ message, payload });
      setPending(null);
    };
    const controller = startRequest(active, () => fail("The response timed out. Please retry."));
    try {
      const data = await requestReply(payload, temple, controller.signal, delta => {
        if (!controller.signal.aborted) setPending(previous => previous && { ...previous, text: previous.text + delta });
      });
      if (controller.signal.aborted) return;
      const answer = assistantMessage(data);
      if (!temple) revision.current = data.revision;
      if (["hi", "te", "en"].includes(data.language)) language.current = data.language;
      setMessages([...messages.slice(0, index), { ...question, turnId: answer.turnId }, answer]);
    } catch (error) {
      if (controller.signal.aborted) return;
      if ([401, 403, 409].includes(error.status)) {
        setNeedsReload(true);
        setHistoryError(error.message);
      } else fail(error instanceof ChatError ? error.message : "Could not finish your reply. Please check your connection.");
    } finally {
      if (active.current === controller) {
        release(active);
        setPending(null);
      }
    }
  };

  const stop = () => {
    if (!pending) return;
    release(active);
    setFailed({ message: "Response stopped.", payload: pending.payload });
    setPending(null);
  };

  return {
    messages, pending, failed, loading, instance, historyError, conversations, needsReload,
    switchThread, toggleHistory, changeArchive, send, stop, feedback,
    retry: () => send(failed.payload.message, failed.payload.replaceTurnId, failed.payload),
  };
}
