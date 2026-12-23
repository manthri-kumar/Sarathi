import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { loadGoogleIdentity } from "./googleSignIn";

// The server challenge expires after five minutes. Refresh while the page is visible.
const REFRESH_AFTER_MS = 4 * 60 * 1000;

export default function GoogleSignInButton({ apiBase, onCredential }) {
  const container = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let active = true;
    let timer;
    let refreshing = false;
    let refreshAt = 0;
    let stopWatchingSize = () => {};
    const controller = new AbortController();
    const slot = container.current;

    const prepare = async () => {
      if (!active || refreshing) return;
      if (document.visibilityState === "hidden") return;
      refreshing = true;
      try {
        const clientId = process.env.REACT_APP_GOOGLE_CLIENT_ID;
        if (!clientId) throw new Error("Google sign-in is unavailable.");
        const [identity, { data }] = await Promise.all([
          loadGoogleIdentity(),
          axios.get(`${apiBase}/api/auth/google/challenge`, { signal: controller.signal }),
        ]);
        if (!active) return;
        if (!data?.nonce || !data?.challenge) throw new Error("Google sign-in is unavailable.");
        identity.initialize({
          client_id: clientId,
          nonce: data.nonce,
          callback: (response) => {
            if (active) onCredential(response, data.challenge);
          },
        });
        let lastWidth = 0;
        const renderButton = () => {
          const width = Math.min(400, Math.max(200, Math.floor(slot.clientWidth)));
          if (width === lastWidth) return;
          lastWidth = width;
          slot.replaceChildren();
          identity.renderButton(slot, {
            type: "standard", theme: "outline", shape: "pill", size: "large",
            text: "continue_with", logo_alignment: "center", width: String(width),
          });
        };
        stopWatchingSize();
        renderButton();
        if (typeof ResizeObserver !== "undefined") {
          const observer = new ResizeObserver(renderButton);
          observer.observe(slot);
          stopWatchingSize = () => observer.disconnect();
        } else {
          window.addEventListener("resize", renderButton);
          stopWatchingSize = () => window.removeEventListener("resize", renderButton);
        }
        setStatus("ready");
        clearTimeout(timer);
        refreshAt = Date.now() + REFRESH_AFTER_MS;
        timer = setTimeout(prepare, REFRESH_AFTER_MS);
      } catch (_) {
        if (active) {
          stopWatchingSize();
          slot.replaceChildren();
          setStatus("error");
        }
      } finally {
        refreshing = false;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible" && Date.now() >= refreshAt) {
        clearTimeout(timer);
        prepare();
      }
    };
    prepare();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      controller.abort();
      stopWatchingSize();
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      slot?.replaceChildren();
    };
  }, [apiBase, attempt, onCredential]);

  return (
    <div className="google-signin">
      <div className="google-signin-slot" ref={container} />
      {status === "loading" && <span role="status">Loading Google sign-in…</span>}
      {status === "error" && (
        <button type="button" className="google-signin-retry" onClick={() => {
          setStatus("loading");
          setAttempt((value) => value + 1);
        }}>Retry Google sign-in</button>
      )}
    </div>
  );
}
