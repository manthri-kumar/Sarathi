"use strict";

// Provider modules implement { id, categories, search(request) }. Keep onboarding
// in this registry so trip planners and chat do not import vendors directly.
const providers = [];

function registerProvider(provider) {
  if (!provider || typeof provider.id !== "string" || !Array.isArray(provider.categories) || typeof provider.search !== "function") {
    throw new TypeError("Invalid travel pricing provider");
  }
  if (providers.some((entry) => entry.id === provider.id)) throw new Error(`Duplicate pricing provider: ${provider.id}`);
  providers.push(provider);
}

function listProviders() { return [...providers]; }

module.exports = { registerProvider, listProviders };
