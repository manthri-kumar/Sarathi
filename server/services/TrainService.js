"use strict";

const { resolveStationCodes } = require("../data/cityStationMap");
const TRAIN_CLASSES = ["General", "Sleeper", "3AC", "2AC", "1AC", "2S", "3E", "CC", "EC"];
const CLASS_CODES = { General: "GENERAL", Sleeper: "SL", "3AC": "3A", "2AC": "2A", "1AC": "1A", "2S": "2S", "3E": "3E", CC: "CC", EC: "EC" };

const trainClassMenu = () => "🚆 Choose your preferred class. Availability depends on the train and date.\n" +
  TRAIN_CLASSES.map((name, index) => `${index + 1}. ${name}`).join("\n") +
  "\nIf you know the train number, include it with the class (for example, SL on train 12623).";

function trainSelection(input) {
  const trainNumber = input.match(/\b\d{5}\b/)?.[0];
  const choice = input.replace(/\b(?:on\s+)?(?:train\s+)?\d{5}\b/i, "").trim().replace(/\s+/g, "").toUpperCase();
  const klass = TRAIN_CLASSES.find((name, index) => String(index + 1) === choice || name.toUpperCase() === choice || CLASS_CODES[name] === choice);
  return klass ? { type: "train", option: "Train", klass, ...(trainNumber && { trainNumber }) } : null;
}

module.exports = { TRAIN_CLASSES, CLASS_CODES, trainClassMenu, trainSelection, resolveStationCodes };
