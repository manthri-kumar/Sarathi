"use strict";

const axios = require("axios");
const ProviderError = require("./ProviderError");

class BraveSearchProvider {
  constructor({ apiKey = process.env.BRAVE_SEARCH_API_KEY, endpoint = "https://api.search.brave.com/res/v1/web/search", timeoutMs = 8_000 } = {}) {
    this.apiKey = apiKey;
    this.endpoint = endpoint;
    this.timeoutMs = timeoutMs;
    this.name = "brave";
  }

  async search(query, { maxResults = 5, freshness = null, signal } = {}) {
    if (!this.apiKey) throw new ProviderError("PROVIDER_NOT_CONFIGURED", "Web research provider is not configured.");
    if (typeof query !== "string" || query.trim().length < 2) throw new ProviderError("INVALID_QUERY", "Research query is invalid.");

    try {
      const response = await axios.get(this.endpoint, {
        params: { q: query.trim().slice(0, 500), count: Math.max(1, Math.min(10, Number(maxResults) || 5)), freshness: freshness || undefined },
        headers: { Accept: "application/json", "X-Subscription-Token": this.apiKey },
        timeout: this.timeoutMs,
        signal, maxRedirects: 0,
        maxContentLength: 1_000_000,
      });

      return (Array.isArray(response.data?.web?.results) ? response.data.web.results : []).map((item) => ({
        title: typeof item.title === "string" ? item.title : "",
        url: typeof item.url === "string" ? item.url : "",
        excerpt: typeof item.description === "string" ? item.description : "",
        score: null,
        provider: this.name,
      }));
    } catch (error) {
      const status = error.response?.status;
      throw new ProviderError(
        status === 429 ? "PROVIDER_RATE_LIMITED" : "PROVIDER_REQUEST_FAILED",
        "Web research provider request failed.",
        { retryable: status === 408 || status === 429 || status >= 500, cause: error }
      );
    }
  }
}

module.exports = BraveSearchProvider;
