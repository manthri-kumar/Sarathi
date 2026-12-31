"use strict";

const mongoose = require("mongoose");

const ChatConversationSchema = new mongoose.Schema({
  userId: { type: String, required: true, index: true },
  title: { type: String, required: true, maxlength: 80 },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
}, { timestamps: true });

ChatConversationSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model("ChatConversation", ChatConversationSchema);
