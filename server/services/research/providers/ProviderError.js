"use strict";

class ProviderError extends Error {
  constructor(code, message, { retryable = false, partial = false, cause = null } = {}) {
    super(message);
    this.name = "ProviderError";
    this.code = code;
    this.retryable = retryable;
    this.partial = partial;
    this.cause = cause;
  }
}

module.exports = ProviderError;
