# Sarathi product vision audit

**Date:** 2026-12-28. **Status:** Identified. **Decision:** Focus the first pilot on trustworthy regional attraction and temple discovery, honest trip estimates, and reliable saved plans. “Less time planning. More time experiencing” is the acceptance test.

The repository has separate Day Planner, budget Trip Planner, PlanMyTrip/Itinerary, and chat planning flows. They do not share one itinerary or price contract. This adds work for travelers and makes “AI itinerary” a misleading umbrella claim. Keep the entry points for now, but converge on one canonical trip object and one feasibility service before marketing end-to-end planning.

The credible differentiation hypothesis is **evidence-backed regional cultural trips with transparent budgets**. Google Maps already has discovery and lists; Wanderlog already combines maps, routes and budgets. Sarathi has no measured retention, customer interviews, or demonstrated exclusive feature. Test a narrow pilot journey: find a real place, read source-supported context, construct a feasible plan, save it, and reopen it on a different session.

Current product claims were reduced in `client/src/components/Auth/AuthPage.js` because live updates, first-hand expertise, and broad reliability are not established by the implementation. See [feature review](../production-readiness/04-feature-review.md) for the older baseline; its statuses are historical and must be rechecked.
