"use strict";
const { AsyncLocalStorage } = require("node:async_hooks");
const storage = new AsyncLocalStorage();

const chatRequestContext = (req, res, next) => {
  const controller = new AbortController();
  const cancel = () => { if (!res.writableEnded) controller.abort(); };
  res.once("close", cancel);
  return storage.run({ signal: controller.signal }, next);
};

const requestSignal = () => storage.getStore()?.signal;
const setChatStream = (onDelta) => {
  const current = storage.getStore();
  if (current) current.onDelta = typeof onDelta === "function" ? onDelta : undefined;
};
const setChatLanguage = (language) => {
  const current = storage.getStore();
  if (current && ["en", "hi", "te"].includes(language)) current.language = language;
};
const chatLanguage = () => storage.getStore()?.language;
const chatStream = () => storage.getStore()?.onDelta;
module.exports = { chatRequestContext, requestSignal, setChatStream, setChatLanguage, chatLanguage, chatStream };
