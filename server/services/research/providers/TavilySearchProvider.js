"use strict";

const axios = require("axios");
const ProviderError = require("./ProviderError");

class TavilySearchProvider {
  constructor({ apiKey = process.env.TAVILY_API_KEY, endpoint = "https://api.tavily.com/search", timeoutMs = 8_000 } = {}) {
    this.apiKey = apiKey;
    this.endpoint = endpoint;
    this.timeoutMs = timeoutMs;
    this.name = "tavily";
  }

  async search(query, { maxResults = 5, searchDepth = "basic", topic = "general", signal } = {}) {
    if (!this.apiKey) throw new ProviderError("PROVIDER_NOT_CONFIGURED", "Web research provider is not configured.");
    if (typeof query !== "string" || query.trim().length < 2) throw new ProviderError("INVALID_QUERY", "Research query is invalid.");

    try {
      const response = await axios.post(this.endpoint, {
        api_key: this.apiKey,
        query: query.trim().slice(0, 500),
        max_results: Math.max(1, Math.min(10, Number(maxResults) || 5)),
        search_depth: searchDepth === "advanced" ? "advanced" : "basic",
        topic: topic === "news" ? "news" : "general",
        include_answer: false,
        include_raw_content: false,
      }, { timeout: this.timeoutMs, maxContentLength: 1_000_000, signal, maxRedirects: 0 });

      return (Array.isArray(response.data?.results) ? response.data.results : []).map((item) => ({
        title: typeof item.title === "string" ? item.title : "",
        url: typeof item.url === "string" ? item.url : "",
        excerpt: typeof item.content === "string" ? item.content : "",
        score: Number.isFinite(Number(item.score)) ? Number(item.score) : null,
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

module.exports = TavilySearchProvider;
