# Sarathi implementation roadmap

1. **P0 release gates:** configure the new photo proxy's `PUBLIC_API_URL`, verify provider status/error handling and rate limits in staging, run owned save/reopen/delete round trips, and verify auth and cross-user isolation. Local key-safe URLs and request limits are implemented.
2. **Travel correctness:** verify the new opening/travel/lunch scheduler with live route data and real dates. Keep full selected-place identity and dates through persistence; consolidate remaining planner/chat schemas after the staged round trip.
3. **Budget:** replace generic allowances with dated provider quotes where licensed and available; keep estimate ranges and assumptions otherwise. Origin, return/one-way choice, room occupancy and local travel now feed deterministic local estimates; validate real routes and parking/entry assumptions.
4. **Research:** evaluate the new Place ID resolution and cited/abstaining answers against same-name and low-information temples. Verify operational facts and expire stale records.
5. **UX and release:** complete responsive/authenticated staging pass, provider-outage drills, monitoring, backup/restore and rollback. Pilot one region before broad launch.

Each item moves through Identified → Reproduced → Implemented → Tested → Verified in staging. Production deployment, paid provider expansion and destructive migration require explicit approval. See [detailed earlier roadmap](../production-readiness/13-roadmap.md) for dependencies; recheck its baseline before closing items.
