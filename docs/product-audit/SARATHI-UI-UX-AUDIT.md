# Sarathi UI and usability audit

**Observed live:** `https://sarathi-xi.vercel.app/` displayed the desktop signup/landing screen on 2026-12-28. It showed a two-column dark/green layout, signup/login controls and Google sign-in. Authenticated views could not be inspected without a login. The Vercel connector identified frontend commit `53d0123131da4ea5414384cc31c85f71f0b5972f`; the local changes in this report are not deployed.

**Local source findings:** Explore hides selected-city results behind a GPS flag (fixed locally). Place cards used fabricated rating/review/badge defaults and unrelated static photos (removed locally). Trip Planner described a fixed-rate estimator as an AI plan and colored negative remaining budget green (changed locally). The login page claimed live updates and broad reliability without proof (copy reduced locally). Missing images now have an explicit unavailable state.

**Open checks:** inspect login, dashboard, Explore, PlanMyTrip, budget planner, itinerary, My Trips, Saved, Temple Explorer/details, chat and profile at 360, 375, 390, 768, 1024, 1280, 1440 and 1920 px. Capture before/after staging screenshots, check keyboard and screen-reader flows, focus handling, touch navigation, maps, loading/error states and real provider photos. No responsive pass or after screenshot is claimed here.
