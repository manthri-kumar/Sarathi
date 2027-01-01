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
    typeof quote.quoteId === "string" && quote.quoteId.trim() && validAmount(quote.fees) && validAmount(quote.amount) && validAmount(quote.taxes) && validAmount(quote.total) &&
    quote.total === rounded(quote.amount + quote.taxes + quote.fees);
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

  const required = categories.filter(key => !["transport","accommodation"].includes(key) || !Array.isArray(pricing?.requiredCategories) || pricing.requiredCategories.includes(key));
  const missing = required.filter(key => !quotes.some(quote => quote.category === key));
  const complete = !missing.length && quotes.length === required.length &&
    validAmount(pricing?.completeTotal) && pricing.currency === "INR" &&
    pricing.missing?.length === 0 &&
    pricing.completeTotal === rounded(quotes.reduce((sum, item) => sum + item.total, 0));
  const subtotal = quotes.length ? rounded(quotes.reduce((sum, item) => sum + item.total, 0)) : null;
  const balance = validAmount(pricing?.requestedBudget) && subtotal != null ? rounded(pricing.requestedBudget - subtotal) : null;
  return <div className="summary-costs" role="status">
    {quotes.map((quote, index) => <div key={index} className="chat-quote">
      <strong>{quote.category === "localTransport" ? "Local transport" : quote.category} · {money.format(quote.total)}</strong>
      <span>{quote.classification === "live" ? "Live" : "Published"} · Includes {money.format(quote.taxes)} tax and {money.format(quote.fees)} fees · Expires {new Date(quote.expiresAt).toLocaleTimeString()}</span>
      <span><a href={quote.sourceUrl} target="_blank" rel="noopener noreferrer">{quote.provider}</a>
        {" · "}<time dateTime={quote.retrievedAt}>{new Date(quote.retrievedAt).toLocaleString()}</time>
        {httpsUrl(quote.bookingUrl) && <> · <a href={quote.bookingUrl} target="_blank" rel="noopener noreferrer">Book</a></>}
      </span>
    </div>)}
    {selected.length>quotes.length && <p>Quotes expired or could not be verified. Refresh to check again.</p>}
    {!complete && subtotal != null && <strong>Verified subtotal {money.format(subtotal)}</strong>}
    {balance != null && (balance<0 || complete) && <p>{balance<0 ? "Over budget by " : "Budget remaining "}{money.format(Math.abs(balance))}</p>}
    {complete ? <strong>Quoted total {money.format(pricing.completeTotal)}</strong> :
      <p>Current prices unavailable for {missing.join(", ").replace("localTransport", "local transport") || "this trip"}. Budget fit is unverified.</p>}
  </div>;
}
