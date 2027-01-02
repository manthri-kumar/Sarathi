import { useTranslation as useUiTranslation } from "react-i18next";
import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Maximize2, Minimize2, Pencil, RotateCcw, Square, ThumbsDown, ThumbsUp } from "lucide-react";
import "./ChatPanel.css";
import MessageFormatter from "./MessageFormatter";
import ChatCards from "./ChatCards";
import { useChatThread } from "./useChatThread";

const TEMPLE_QUICK_ACTIONS = ["chatTempleHistory", "chatDarshanTimings", "chatTempleReach", "chatNearbyTemples"];
const GENERAL_QUICK_ACTIONS = ["chatBudgetTrip", "chatItinerary", "chatPlacesNearMe", "chatExploreTemples", "chatFindHotels", "chatLocalFood"];


function ChatThread({ closeChat, templeContext, location }) {
  const { t: ui } = useUiTranslation();
  const isTempleMode = !!templeContext;
  const starters = isTempleMode ? TEMPLE_QUICK_ACTIONS : GENERAL_QUICK_ACTIONS;
  const {
    messages, pending, failed, loading, instance, historyError, conversations, needsReload,
    switchThread, toggleHistory, changeArchive, send, stop, feedback, retry,
  } = useChatThread(templeContext,location);
  const [input, setInput] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [edit, setEdit] = useState(null);
  const [copyStatus, setCopyStatus] = useState(null);
  const [scrolledUp, setScrolledUp] = useState(false);
  const bodyRef = useRef(null);
  const inputRef = useRef(null);
  const follow = useRef(true);
  const busy = loading || !!pending;
  const locked = busy || !!edit || needsReload;
  const visible = pending ? [...messages.slice(0, pending.index), pending.question] : messages;
  const asked = new Set(visible.filter(item => item.sender === "user").map(item => item.text));
  const lastReply = !pending && !failed && !edit ? [...messages].reverse().find(item => item.sender === "bot" && !item.welcome) : null;
  const contextualActions = lastReply?.followUps?.filter(item => !asked.has(item.prompt)).slice(0, 4) || [];

  const renameConversation = id => {
    if (!renameValue.trim() || busy) return;
    changeArchive(id, renameValue.trim());
    setRenamingId(null);
  };

  const focusLatest = () => {
    follow.current = true;
    setScrolledUp(false);
    if (bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
  };

  useLayoutEffect(() => {
    focusLatest();
    setEdit(null);
    setInput("");
    setRenamingId(null);
  }, [instance]);

  useLayoutEffect(() => {
    const inputElement = inputRef.current;
    if (inputElement) {
      inputElement.style.height = "auto";
      inputElement.style.height = Math.min(inputElement.scrollHeight, 144) + "px";
    }
    if (follow.current) focusLatest();
  }, [messages, pending, failed, input, conversations]);

  useEffect(() => {
    if (!copyStatus) return;
    const timer = setTimeout(() => setCopyStatus(null), 2200);
    return () => clearTimeout(timer);
  }, [copyStatus]);

  const sendMessage = (text = input, replaceTurnId) => {
    if (busy || needsReload || !text.trim() || (edit && !replaceTurnId)) return;
    if (!replaceTurnId && text === input) setInput("");
    setEdit(null);
    focusLatest();
    send(text, replaceTurnId);
    inputRef.current?.focus({ preventScroll: true });
  };

  const regenerate = user => {
    if (user !== messages[messages.length - 2] &&
      !window.confirm("Regenerate this response and remove the messages after it?")) return;
    sendMessage(user.text, user.turnId);
  };

  const copy = async (msg, target) => {
    try {
      await navigator.clipboard.writeText(msg.type ? target.closest(".chat-entry").querySelector(".chat-answer").innerText : msg.text);
      setCopyStatus({ id: msg.id, label: "Copied" });
    } catch {
      setCopyStatus({ id: msg.id, label: "Select the text to copy it" });
    }
  };

  return (
    <section className={`chat-panel${expanded ? " chat-panel-expanded" : ""}`} aria-label={isTempleMode ? ui("ui_temple_guide") : "Sarathi AI"}>
      {/* ── HEADER ── */}
      <div className="chat-header">
        <div className="chat-header-left">
          <div className="chat-header-avatar-ring">
            <span className="chat-header-avatar">{isTempleMode ? "🛕" : "✦"}</span>
            <span className="chat-status-dot" />
          </div>
          <div className="chat-header-info">
            <h3 className="chat-header-title">{isTempleMode ? ui("ui_temple_guide") : "Sarathi AI"}</h3>
            <span className="chat-header-subtitle">
              {isTempleMode
                ? templeContext.name.length > 34
                  ? templeContext.name.substring(0, 34) + "…"
                  : templeContext.name
                : ui("ui_your_ai_travel_companion")}
            </span>
          </div>
        </div>
        <div className="chat-header-actions">
          <button className="chat-icon-btn chat-expand-btn" onClick={() => setExpanded(value => !value)}
            aria-label={expanded ? ui("ui_return_to_compact_chat") : ui("ui_expand_chat")} aria-pressed={expanded}>
            {expanded ? <Minimize2 size={17} aria-hidden="true" /> : <Maximize2 size={17} aria-hidden="true" />}
          </button>
          {!isTempleMode && <button className="chat-icon-btn" disabled={busy} onClick={toggleHistory} aria-label={ui("ui_conversation_history")}
            title={ui("ui_conversation_history")} aria-expanded={!!conversations}>☷</button>}
          <button className="chat-icon-btn" disabled={busy} onClick={() => switchThread("new")} aria-label={ui("ui_new_chat")} title={ui("ui_new_chat")}>
            ↺
          </button>
          <button
            className="chat-icon-btn chat-close-btn"
            onClick={closeChat}
            aria-label={ui("ui_close")}
          >
            ✕
          </button>
        </div>
      </div>

      {historyError && <div className="chat-history-error" role="alert">{historyError}{needsReload && <button disabled={busy} onClick={() => switchThread("load")}>Reload conversation</button>}</div>}
      <div className="chat-workspace">
      {conversations && !isTempleMode && (
        <div className="chat-history-panel" aria-label={ui("ui_previous_conversations")}>
          <strong>{ui("ui_previous_conversations")}</strong>
          {conversations.length === 0 && <p>{ui("ui_no_saved_conversations_yet_starting_a_new_chat_archives_the_current_thread")}</p>}
          {conversations.map((item) => (
            <div className="chat-history-item" key={item.id}>
              {renamingId === item.id ? (
                <>
                  <input value={renameValue} maxLength={80} aria-label={ui("ui_conversation_title")}
                    onChange={(event) => setRenameValue(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter") renameConversation(item.id); }} />
                  <button disabled={busy || !renameValue.trim()} onClick={() => renameConversation(item.id)}>{ui("ui_save")}</button>
                  <button onClick={() => setRenamingId(null)}>{ui("ui_cancel")}</button>
                </>
              ) : (
                <>
                  <button className="chat-history-title" disabled={busy} onClick={() => switchThread("resume", item.id)}>{item.title}</button>
                  <button onClick={() => { setRenamingId(item.id); setRenameValue(item.title); }} aria-label={`Rename ${item.title}`}>{ui("ui_rename")}</button>
                  <button disabled={busy} onClick={() => {
                    if (window.confirm("Delete this conversation permanently?")) changeArchive(item.id);
                  }} aria-label={`Delete ${item.title}`}>{ui("ui_delete")}</button>
                </>
              )}
            </div>
          ))}
        </div>
      )}


      <div className="chat-thread">
      <div className="chat-body" ref={bodyRef} role="log" aria-label={ui("ui_conversation")}
        onScroll={event => {
          const el = event.currentTarget;
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 72;
          setScrolledUp(!follow.current);
        }}>
        {visible.map((msg, i) => {
          const bot = msg.sender === "bot";
          const user = visible[i - 1];
          const saved = msg.saved || /\b(?:save|store)\b.*\b(?:trip|plan|itinerary)\b/i.test(user?.text);
          const latest = i === visible.length - 1 && !pending;
          return (
            <div className={"chat-row " + msg.sender} key={msg.id}>
              {bot && <div className="chat-avatar" aria-hidden="true">{isTempleMode ? "🛕" : "✦"}</div>}
              <div className="chat-entry">
                {edit?.id === msg.id ? <div className="chat-editor">
                  <textarea autoFocus aria-label="Edit your message" rows={3} maxLength={2000} value={edit.text}
                    onKeyDown={event => { if (event.key === "Escape") setEdit(null); }}
                    onChange={event => setEdit({ ...edit, text: event.target.value })} />
                  <small>Saving replaces this message and all later replies.</small>
                  <div>
                    <button onClick={() => setEdit(null)}>Cancel edit</button>
                    <button disabled={!edit.text.trim() || busy} onClick={() => sendMessage(edit.text, msg.turnId)}>Save edit</button>
                  </div>
                </div> : <>
                  <div className="chat-answer">
                    {msg.text && msg.type !== "savedTrips" && <div className="chat-bubble">
                      {bot ? <MessageFormatter text={msg.text} /> : msg.text}
                      {msg.sources?.length > 0 && <div className="chat-sources">
                        <strong>Sources</strong>
                        {msg.sources.map(({ url, title }, j) =>
                          <a key={j} href={url} target="_blank" rel="noopener noreferrer">[{j+1}] {title}</a>)}
                      </div>}
                    </div>}
                    {msg.type && <ChatCards msg={msg} sendMessage={sendMessage} latest={latest && !locked} />}
                  </div>

                  {!bot && msg.turnId && <div className="chat-message-actions">
                    <button disabled={locked} onClick={() => setEdit(msg)} aria-label="Edit message" title="Edit message">
                      <Pencil size={15} />{ui("ui_edit")}</button>
                  </div>}

                  {bot && !msg.welcome && <div className="chat-message-actions">
                    <button onClick={event => copy(msg, event.currentTarget)} aria-label="Copy response" title="Copy response">
                      {copyStatus?.id === msg.id ? <Check size={15} /> : <Copy size={15} />}
                    </button>
                    {msg.turnId && <>
                      {!saved && user?.turnId === msg.turnId && user.sender === "user" &&
                        <button disabled={locked} aria-label="Regenerate response" title="Regenerate response" onClick={() => regenerate(user)}>
                          <RotateCcw size={15} />
                        </button>}
                      <button aria-label="Helpful" title="Helpful" aria-pressed={msg.feedback === "up"}
                        disabled={locked} onClick={() => feedback(msg.turnId, "up")}><ThumbsUp size={15} /></button>
                      <button aria-label="Not helpful" title="Not helpful" aria-pressed={msg.feedback === "down"}
                        disabled={locked} onClick={() => feedback(msg.turnId, "down")}><ThumbsDown size={15} /></button>
                    </>}
                    {copyStatus?.id === msg.id && <span role="status">{copyStatus.label}</span>}
                  </div>}
                </>}
              </div>
            </div>
          );
        })}
        {pending && <div className="chat-row bot">
          <div className="chat-avatar" aria-hidden="true">✦</div>
          {pending.text ? <div className="chat-bubble chat-streaming">
            <MessageFormatter text={pending.text} />
          </div> : <div className="chat-typing" role="status">
            <span className="sr-only">{ui("ui_sarathi_is_thinking")}</span><span /><span /><span />
          </div>}
        </div>}
        {failed && <div className="chat-failure" role="alert">
          <p>{failed.payload.message}</p>
          <span>{failed.message}</span>
          <button className="chat-retry-btn" disabled={locked} onClick={() => { focusLatest(); retry(); }}>{ui("ui_retry")}</button>
        </div>}
        {loading && !instance && !isTempleMode && <p role="status">Loading conversation…</p>}
      </div>

      <div className="chat-footer">
        {scrolledUp && <button className="chat-latest" onClick={focusLatest} aria-label="Scroll to latest message">
          <ArrowDown size={17} /></button>}
        {!asked.size && !failed && !historyError && !loading && <div className="chat-suggestions">
          {starters.map(action => <button key={action} className="chat-sug-pill" onClick={() => sendMessage(ui(action))}>{ui(action)}</button>)}
        </div>}
        {asked.size > 0 && contextualActions.length > 0 && <div className="chat-suggestions chat-context-actions" aria-label={ui("chatFollowUps")}>
          {contextualActions.map(item => <button key={item.prompt} disabled={locked} className="chat-sug-pill"
            onClick={() => sendMessage(item.prompt)}>{item.label}</button>)}
        </div>}
        <div className="chat-input-row">
          <textarea ref={inputRef} rows={1} value={input} maxLength={2000} disabled={!!edit || needsReload}
            onChange={event => setInput(event.target.value)} aria-label={ui("ui_message_sarathi")}
            onKeyDown={event => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
              if (window.matchMedia?.("(pointer: coarse)").matches) return;
              event.preventDefault();
              sendMessage();
            }}
            placeholder={isTempleMode ? ui("ui_ask_about_temple", { name: templeContext.name }) : ui("ui_ask_sarathi")}
            className="chat-input-field" />
          <button className="chat-send-btn" onClick={pending ? stop : () => sendMessage()}
            disabled={!pending && (locked || !input.trim())} aria-label={ui(pending ? "ui_stop_response" : "ui_send")}>
            {pending ? <Square size={15} fill="currentColor" /> : <ArrowUp size={21} />}
          </button>
        </div>
      </div>
      </div>
      </div>
    </section>
  );
}

export default function ChatPanel(props) {
  const temple = props.templeContext;
  return <ChatThread key={temple?.placeId || temple?.id || temple?.name || "travel"} {...props} />;
}
