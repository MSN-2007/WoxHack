# Build progress (for resuming)

All 9 phases done: backend, engines (39 tests), seed, citizen/volunteer/admin portals, sockets, alerts + escalation, README.
Verified: production build, socket end-to-end flow script, headless screenshots at 375px and 1440px.

Possible next steps (not started): ESLint pass over the client, deploy to a public host.

## Pivot: alerts for everyone (2026-12-16) — DONE
- /live public page, guest SOS + tracking, `public:alert` siren takeover, landing repositioned.
- Maps: OSM tiles with auto-fallback to Esri (CARTO needed a key) + Referrer-Policy strict-origin-when-cross-origin (OSM was 403ing).
- Public stats count only non-demo users (User.isDemo). After pulling: rerun `npm run setup` (schema changed).
- QA fixes: volunteer setup white screen (useOutlet), /live fully translated (i18n/live.ts), map inside guest SOS sheet, analytics labels, operator wording in phone-call wizard, Large text on volunteer header.
- 2026-12-17: read-aloud hardened (sentence chunks, voice pick, clean English fallback + toast), volunteer screens in EN/TE/HI (i18n/volunteer.ts) with language switch, page transitions made enter-only (exit around <Outlet> stalled → blank mission page).
