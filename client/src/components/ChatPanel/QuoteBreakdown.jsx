import React, { useEffect, useState } from "react";
import { httpsUrl } from "./chatMessages";

const categories = ["transport", "accommodation", "food", "activities", "localTransport"];
const maxAge = 15 * 60 * 1000;
const deadline = quote => Math.min(Date.parse(quote?.expiresAt), Date.parse(quote?.retrievedAt) + maxAge);
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const validAmount = value => Number.isFinite(value) && value >= 0;
const rounded = value => Math.round(value * 100) / 100;

function isCurrent(quote, now) {
  return quote?.currency === "INR" && categories.includes(quote.category) &&
    quote.coverage === "requested_trip" && quote.availability === "available" &&
    ["live", "published"].includes(quote.classification) &&
    typeof quote.provider === "string" && quote.provider.trim() && httpsUrl(quote.sourceUrl) &&
    Date.parse(quote.retrievedAt) <= now && deadline(quote) > now &&
    validAmount(quote.amount) && validAmount(quote.taxes) && validAmount(quote.total) &&
    quote.total === rounded(quote.amount + quote.taxes);
}

// The backend chooses offers. If a quote expires while the panel remains open,
// hide its amount and invalidate the complete total until the next fresh search.
export default function QuoteBreakdown({ pricing }) {
  const [, tick] = useState(0);
  const now = Date.now();
  const selected = Array.isArray(pricing?.selectedQuotes) ? pricing.selectedQuotes : [];
  const quotes = selected.filter(item => isCurrent(item, now));
  const nextExpiry = Math.min(...quotes.map(deadline));
  useEffect(() => {
    if (!Number.isFinite(nextExpiry)) return;
    const timer = setTimeout(() => tick(n => n + 1), Math.max(0, nextExpiry - Date.now() + 1));
    return () => clearTimeout(timer);
  }, [nextExpiry]);

  const missing = categories.filter(key => !quotes.some(quote => quote.category === key));
  const complete = !missing.length && quotes.length === categories.length &&
    validAmount(pricing?.completeTotal) && pricing.currency === "INR" &&
    pricing.missing?.length === 0 &&
    pricing.completeTotal === rounded(quotes.reduce((sum, item) => sum + item.total, 0));
  return <div className="summary-costs" role="status">
    {quotes.map((quote, index) => <div key={index} className="chat-quote">
      <strong>{quote.category === "localTransport" ? "Local transport" : quote.category} · {money.format(quote.total)}</strong>
      <span>{quote.classification === "live" ? "Live" : "Published"} · Includes {money.format(quote.taxes)} tax</span>
      <span><a href={quote.sourceUrl} target="_blank" rel="noopener noreferrer">{quote.provider}</a>
        {" · "}<time dateTime={quote.retrievedAt}>{new Date(quote.retrievedAt).toLocaleString()}</time>
        {httpsUrl(quote.bookingUrl) && <> · <a href={quote.bookingUrl} target="_blank" rel="noopener noreferrer">Book</a></>}
      </span>
    </div>)}
    {complete ? <strong>Quoted total {money.format(pricing.completeTotal)}</strong> :
      <p>Current prices unavailable for {missing.join(", ").replace("localTransport", "local transport") || "this trip"}. Budget fit is unverified.</p>}
  </div>;
}
