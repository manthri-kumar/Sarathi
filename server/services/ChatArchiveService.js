"use strict";

const ChatConversation = require("../models/ChatConversation");

const { entries, stateOf, restoreState } = require("./ChatTurns");

const titleFromHistory = (history = []) => {
  const first = history.find((entry) => entry.role === "user" && entry.content?.trim());
  return first ? first.content.replace(/\s+/g, " ").trim().slice(0, 80) : "Travel conversation";
};

const archiveSession = async (session) => {
  const messages = entries(session);
  if (!messages.some((entry) => entry.role === "user")) return null;
  const snapshot = { ...stateOf(session), history: messages.map(h => h.toObject ? h.toObject() : { ...h }) };
  if (session.archiveId) {
    const saved = await ChatConversation.findOneAndUpdate(
      { _id: session.archiveId, userId: session.userId }, { $set: { snapshot } }, { new: true }
    );
    if (saved) return saved;
  }
  return ChatConversation.create({
    userId: session.userId, title: session.archiveTitle || titleFromHistory(messages), snapshot,
  });
};

const restoreSession = (session, snapshot = {}) => {
  restoreState(session, snapshot);
  session.transcript = Array.isArray(snapshot.history) ? snapshot.history.slice(-200) : [];
  session.history = session.transcript.slice(-12).map(({role, content, at}) => ({role, content, at}));
};

module.exports = { archiveSession, restoreSession, titleFromHistory };
