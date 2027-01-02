---
name: sarathi-development
description: Develop or audit the Sarathi travel platform with its trust, pricing, language, privacy, and release requirements.
---

# Sarathi development

Work from the current repository and `docs/product-audit/SARATHI-2-PROGRESS.md`. Check `git status` and the latest commit before changing code. Keep that progress file current at milestones. Preserve the established dark charcoal and emerald visual identity, personal data, authentication, and functional journeys. Use user-provided design images as references, never as proof of deployed functionality.

## Product contracts

- Sarathi helps travelers in India plan realistic trips, discover places and temples, and retain a coherent conversation in English, Telugu, Hindi, and mixed turns.
- Groq may interpret and explain travel requirements. It may not invent prices, availability, hours, distances, citations, or bookings. Reuse the central pricing contract. Show live quotes only with provider, scope, timestamp, availability, tax and booking information. Label published prices, estimates, and missing data distinctly. Never claim budget fit if required expenses are missing.
- Resolve place and temple identity before making factual claims. Cite passages that support each claim, distinguish tradition from documented history, and report conflicting or unavailable evidence.
- Validate itinerary opening hours, outbound and return travel, travel time, meal and rest buffers, dates, and changes to existing trips. Show unscheduled or unverified portions explicitly.
- Place discovery uses provider IDs, coordinates, category checks, and exact distance validation. Do not silently assume GPS city or show commercial services as tourist attractions.
- Preserve account isolation and explicit location consent. Test with disposable accounts; never modify another user's history or trips.

## Implementation and release

Use the approved Sarathi references for layout and hierarchy. Keep the original dashboard sequence and authentication design. Reuse the navy, charcoal, forest green and emerald tokens in `client/src/styles/premium.css`. Check English, Telugu and Hindi with the document language set correctly. Translate interface labels without changing provider names, quoted passages or prices.

For visual changes, retain before and after evidence at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 px. Review the rendered screenshots as well as overflow checks. Use disposable accounts and describe which results use fixtures.

Use the destination catalog for the dashboard's GPS independent collection. Keep each photo's source, author and license with its destination. Use the shared photographic cards in Explore. Fetch only the active Explore category and cancel outdated location requests. Regional dishes need a supporting source. Preserve the separate 150 km dashboard recommendation flow.

Work one phase at a time, read only related files, and run focused tests after a change. At a release boundary run both full suites, a production build, and authenticated desktop/mobile browser journeys. Inspect generated answers and actual provider response bodies, not just status codes. Record fixture and live evidence separately, including limitations and provider request cost.

Review staged files for secrets, `.env`, personal files, and unrelated artifacts. Do not infer permission to provision a paid provider or deploy from this skill. Follow the current user's authorization. Confirm the actual Git commit and deployed frontend/backend versions; use a safe rollback if a critical regression appears. Keep public launch at NO-GO while critical trust, security, accuracy, or user-data criteria remain unverified.
