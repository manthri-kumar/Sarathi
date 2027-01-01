"use strict";

const dns = require("dns").promises;
const net = require("net");
const https = require("https");
const axios = require("axios");
const ProviderError = require("./providers/ProviderError");

const MAX_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 3;

const isPrivateIpv4 = (ip) => {
  const octets = ip.split(".").map(Number);
  return octets.length === 4 && (
    octets[0] === 10 || octets[0] === 127 ||
    (octets[0] === 169 && octets[1] === 254) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31) ||
    (octets[0] === 192 && octets[1] === 168) ||
    (octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127) ||
    (octets[0] === 192 && octets[1] === 0) ||
    (octets[0] === 198 && [18,19].includes(octets[1])) ||
    (octets[0] === 198 && octets[1] === 51 && octets[2] === 100) ||
    (octets[0] === 203 && octets[1] === 0 && octets[2] === 113) ||
    octets[0] >= 224 ||
    octets[0] === 0
  );
};

const isPrivateIp = (ip) => {
  if (net.isIPv4(ip)) return isPrivateIpv4(ip);
  if (net.isIPv6(ip)) return !/^[23][0-9a-f]{3}:/i.test(ip) || /^(?:2001:(?:0+:|db8:)|2002:)/i.test(ip);
  return true;
};

const resolvePublicUrl = async (value) => {
  let url;
  try { url = new URL(value); } catch { throw new ProviderError("INVALID_SOURCE_URL", "Source URL is invalid."); }
  if (url.protocol !== "https:") throw new ProviderError("INVALID_SOURCE_URL", "Only HTTPS source URLs are supported.");
  if (!url.hostname || url.port || url.username || url.password || net.isIP(url.hostname) ||
      url.hostname.startsWith("[") || !url.hostname.includes(".") || url.href.length > 2048)
    throw new ProviderError("INVALID_SOURCE_URL", "Source URL is not allowed.");

  const records = await dns.lookup(url.hostname, { all: true, verbatim: true }).catch(() => []);
  if (!records.length || records.some((record) => isPrivateIp(record.address))) {
    throw new ProviderError("PRIVATE_SOURCE_BLOCKED", "Source URL resolves to a private or unavailable network.");
  }
  return { url, record: records.find(record => record.family === 4) || records[0] };
};
const validatePublicUrl = async value => (await resolvePublicUrl(value)).url;

const stripUnsafeMarkup = (html = "") => html
  .replace(/<script[\s\S]*?<\/script>/gi, " ")
  .replace(/<style[\s\S]*?<\/style>/gi, " ")
  .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/<(nav|footer|header|form|aside)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
  .replace(/<\/(?:p|li|div|h[1-6])>/gi, "\n")
  .replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/gi, " ")
  .replace(/&amp;/gi, "&")
  .replace(/[\t \r]+/g, " ")
  .replace(/ *\n[\s]*/g, "\n")
  .trim();

const fetchPublicDocument = async (initialUrl, { timeoutMs = 8_000, maxBytes = MAX_BYTES, signal } = {}) => {
  let current = initialUrl;
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect += 1) {
    signal?.throwIfAborted();
    const { url, record } = await resolvePublicUrl(current);
    // Bind TLS to the address we validated. Re-resolve and check each redirect.
    const httpsAgent = new https.Agent({ keepAlive: false, lookup: (_host, options, callback) =>
      options.all ? callback(null, [record]) : callback(null, record.address, record.family) });
    try {
      const response = await axios.get(url.toString(), {
        timeout: timeoutMs,
        signal, httpsAgent, proxy: false,
        maxRedirects: 0,
        maxContentLength: maxBytes,
        responseType: "text",
        headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "SarathiResearch/1.0" },
        validateStatus: (status) => status >= 200 && status < 400,
      });
      if (response.status >= 300) {
        const location = response.headers?.location;
        if (!location || redirect === MAX_REDIRECTS) throw new ProviderError("REDIRECT_LIMIT", "Source redirect policy rejected the page.");
        current = new URL(location, url).toString();
        continue;
      }
      const contentType = String(response.headers?.["content-type"] || "").toLowerCase();
      if (contentType && !contentType.includes("text/html") && !contentType.includes("application/xhtml+xml") && !contentType.includes("text/plain")) {
        throw new ProviderError("UNSUPPORTED_SOURCE_TYPE", "Source is not a supported text document.");
      }
      const html = String(response.data || "");
      const title = stripUnsafeMarkup(html.match(/<title[^>]*>([\s\S]+?)<\/title>/i)?.[1] || "");
      const text = stripUnsafeMarkup(html.match(/<main[^>]*>([\s\S]+?)<\/main>/i)?.[1] || html).slice(0, maxBytes);
      return { url: url.toString(), title, contentType, text, truncated: text.length >= maxBytes,
        retrievedAt: new Date().toISOString(), modifiedAt: response.headers?.["last-modified"] || null };
    } catch (error) {
      signal?.throwIfAborted();
      if (error instanceof ProviderError) throw error;
      const status = error.response?.status;
      throw new ProviderError("SOURCE_FETCH_FAILED", "Source document could not be retrieved.", { retryable: status === 408 || status === 429 || status >= 500, cause: error });
    } finally { httpsAgent.destroy(); }
  }
  throw new ProviderError("REDIRECT_LIMIT", "Source redirect policy rejected the page.");
};

module.exports = { isPrivateIp, validatePublicUrl, stripUnsafeMarkup, fetchPublicDocument };
