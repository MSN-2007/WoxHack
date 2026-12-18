# ClimateSOS — no one left behind

**Problem statement 8.2.** In floods and cyclones, evacuation orders reach whole communities, but not everyone can respond the same way. Elderly people living alone, people with disabilities, pregnant women, young children and people without transport need extra help, and in the rush they are often missed.

**ClimateSOS** finds those people before and during an emergency, ranks them by urgency and location, matches them to the nearest *suitable* volunteer (right vehicle, skills, language), and tracks every request until the person is safe. Demo scenario: **Musi River flooding, Hyderabad.**

## For everyone, priority for the vulnerable

- **`/live` (no sign-up):** anyone checks "am I in danger?" by GPS or map tap, sees nearest shelters with directions, and gets a full-screen siren alert (vibration, notification, read-aloud) the moment the control room broadcasts.
- **Guest SOS:** name + phone + one tap creates a scored help request; the guest tracks the volunteer live on the same page.
- Registered vulnerable people still get scored, matched and auto-escalated first. That is the USP.
- Public counts on the landing page show real sign-ups only (seeded demo users are flagged `isDemo`).
- **Describe needs in your own words (AI):** on the registration form a person types their difficulties in English, Telugu or Hindi ("my mother can't walk since her stroke and uses oxygen at night"). Claude (`claude-opus-5-5`, structured output) maps it to mobility, medical, impairment, pregnancy and household needs, ticks the boxes for review, and writes a summary for the volunteer. With no Claude credentials it falls back to an offline keyword matcher (`server/src/services/needsService.ts`), so it never breaks. Endpoint: `POST /api/profiles/understand`.
- **Siren + vibration on the victim's phone:** when the control room broadcasts, signed-in citizens get a 5-second siren, vibration (Android), a system notification and the full-screen alert.
- Maps use free OpenStreetMap tiles with automatic fallback to Esri World Street Map; no API key.

Public API: `GET /api/public/live`, `POST /api/public/sos`, `GET /api/public/requests/:id`.

## Required functionality → where it lives

| # | Requirement | In the app |
|---|---|---|
| 1 | Users register their assistance needs | Citizen 6-step wizard (self or family member): location by GPS or map tap, mobility, medical dependencies, impairments, pregnancy, infants, living alone, vehicle, emergency contact. Control room can also **Register by phone call**. |
| 2 | System identifies who needs extra evacuation support | Explainable vulnerability score on every person (`server/src/engine/priority.ts`), **People** page filtered to "needs evacuation support", and the **alert → check-in → auto-escalation** loop that flags everyone who stays silent. |
| 3 | Volunteers register and offer help | Volunteer sign-up with vehicle, skill chips, capacity and location; availability switch; "Nearby" list with **I'll take this**. |
| 4 | Requests on a location-based map | Control-room live map: priority-coloured requests (pulsing CRITICAL), clustered; gliding volunteer markers; shelters with capacity bars; hazard-zone polygons; draw tool for new zones. Citizen and volunteer mini-maps. |
| 5 | Prioritised by urgency | Priority score 0–100 with breakdown, re-scored every 60 s as waiting time grows; priority queue; top-3 volunteer matches with plain-English reasons; **Auto-assign** and **Auto-assign all CRITICAL**. |
| 6 | Tracks whether help was provided | PENDING → ASSIGNED → EN_ROUTE → REACHED → EVACUATED / SAFE with a timeline event for every change, live on all three portals, shelter occupancy updates, response-time analytics and a full audit log. |

## Architecture

```mermaid
flowchart LR
  subgraph Phones & laptops
    C[Citizen app<br/>mobile-first]
    V[Volunteer app<br/>mobile-first]
    A[Control room<br/>desktop, dark]
  end
  C & V & A -- REST /api (JWT) --> E[Express 5 + zod]
  C & V & A <-- Socket.IO rooms<br/>admin · volunteer:id · citizen:id · zone:id --> S[Socket.IO]
  E --> SV[Services<br/>requests · alerts · volunteers · shelters]
  S --- SV
  SV --> EN[Engine — pure, unit-tested<br/>priority · matching · geo · lifecycle · check-in]
  SV --> P[(Prisma → SQLite<br/>Postgres-compatible)]
  J[Scheduler<br/>re-score 60 s · escalate 5 s] --> SV
  E -. production .-> UI[Serves built React app]
```

```
shared/            types, labels and geo helpers used by both sides
server/src/
  engine/          priority.ts, matching.ts, geo.ts, lifecycle.ts, checkin.ts (+ __tests__)
  services/        business logic, socket broadcasts, audit log
  controllers/ routes/ validators/ middleware/ sockets/ prisma/ config/ utils/
client/src/
  components/ui    Button, Card, Badge, Input, Select, Modal, Drawer, Tabs, Stepper, Toggle, Skeleton, EmptyState, StatCard…
  components/map   BaseMap, markers, zones, draw control
  pages/ features/ hooks/ store/ lib/ i18n/ styles/
```

## Priority formula (`server/src/engine/priority.ts`)

| Factor | Points |
|---|---|
| Age ≥ 75 / 60–74 / under 5 | +25 / +15 / +20 |
| Lives alone | +15 |
| Bedridden / wheelchair / needs help walking | +30 / +25 / +15 |
| Oxygen, dialysis (each) / insulin / other medical | +25 / +15 / +10 |
| Pregnant (3rd trimester) | +20 (+25) |
| Children under 5 at home | +8 each, max +16 |
| Visual / hearing / cognitive impairment | +10 each |
| No vehicle | +10 |
| Inside an active hazard zone | severity × 6 |
| Pressed SOS / unresponsive after alert | +40 / +30 |
| Waiting time | +1 per 2 min pending, max +20 |

Capped at 100. **CRITICAL ≥ 75 · HIGH 50–74 · MEDIUM 30–49 · LOW < 30.** Every point is stored as a readable line (`[{label: "Uses wheelchair", points: 25}, …]`) and shown to the control room, the volunteer and the family.

**Matching** (`engine/matching.ts`): only available volunteers under capacity; wheelchair/bedridden people require a car, van or boat; medical needs prefer MEDICAL then FIRST_AID; FLOOD zones severity ≥ 4 prefer boats then swimmers; bonus for speaking the person's language and sign language for hearing-impaired; distance scores 50 → 0 over 15 km; −10 per mission already running. ETA at 20 km/h.

## Tech stack

React 18, Vite, TypeScript, Tailwind (design tokens as CSS variables), Framer Motion, React Router, React-Leaflet + leaflet-draw + marker clustering (OpenStreetMap), Recharts, lucide-react, sonner, socket.io-client, Zustand, react-hook-form + zod · Node, Express 5, Socket.IO, Prisma + SQLite, JWT + bcrypt, zod, helmet, cors, express-rate-limit, pino · Vitest (39 tests).

## Run it (3 commands)

Requires Node 18.18+. Optional: `ANTHROPIC_API_KEY` in `server/.env` (or `ant auth login`) turns on the AI needs reader.

```bash
cp .env.example server/.env      # then set JWT_SECRET to any long random string
npm run setup                    # install, create the database, seed the Musi scenario
npm run build && npm start       # one server on http://localhost:4000 (API + sockets + UI)
```

Development with hot reload: `npm run dev` (Vite on :5173 proxies to the API on :4000). Tests: `npm test`. Re-seed any time: `npm run seed`.

## Demo logins

| Role | Phone | Password |
|---|---|---|
| Control room | `9000000000` | `admin123` |
| Citizen (Ravi Kumar, manages himself + his mother Lakshmi Devi, Chaderghat) | `9100000001` | `citizen123` |
| Volunteer (Arjun Reddy, car, first aid, Telugu) | `9200000001` | `volunteer123` |

All seeded citizens use `citizen123` (9100000001–9100000031) and all volunteers `volunteer123` (9200000001–9200000015). The login page has tap-to-fill buttons.

## Open it on 3 phones / laptops at once

Phones only allow GPS on HTTPS, so expose the server through a tunnel:

```bash
npm run build && npm start                        # terminal 1
cloudflared tunnel --url http://localhost:4000    # terminal 2 (or: ngrok http 4000)
```

Open the printed `https://….trycloudflare.com` URL on every device:

1. **Laptop** → sign in as control room → Dashboard.
2. **Phone 1** → sign in as the citizen.
3. **Phone 2** → sign in as the volunteer.

On the same Wi-Fi you can also use `http://<laptop-ip>:4000` (printed at startup); everything works except GPS, so tap the map to set a location.

## API

All responses are `{ ok: true, data }` or `{ ok: false, error: { code, message, details } }`.

| Method & path | Who |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login`, `GET/PATCH /api/auth/me` | anyone / signed in |
| `GET /api/public/stats`, `GET /api/shelters` | public |
| `GET /api/citizen/overview`, `GET /api/citizen/requests` | citizen |
| `GET/POST /api/profiles`, `GET/PUT/DELETE /api/profiles/:id`, `POST /api/profiles/preview-score` | citizen (own) / admin |
| `POST /api/profiles/:id/sos`, `POST /api/profiles/:id/help` | citizen / admin |
| `POST /api/profiles/by-phone` | admin |
| `GET/POST /api/requests`, `POST /api/requests/auto-assign-critical` | admin |
| `GET /api/requests/:id`, `GET /api/requests/:id/matches`, `POST /api/requests/:id/assign` | role-checked / admin |
| `POST /api/requests/:id/claim`, `POST /api/requests/:id/respond` | volunteer |
| `POST /api/requests/:id/status`, `POST /api/requests/:id/notes` | admin, assigned volunteer, owning citizen (cancel) |
| `GET /api/volunteers`; `GET /api/volunteer/overview`, `PUT /api/volunteer/profile`, `PATCH /api/volunteer/availability`, `POST /api/volunteer/location` | admin; volunteer |
| `POST/PUT/DELETE /api/shelters[/:id]` | admin |
| `GET/POST /api/zones`, `PATCH/DELETE /api/zones/:id` | signed in / admin |
| `GET/POST /api/alerts`, `GET /api/alerts/:id`, `POST /api/alerts/:id/escalate`, `PATCH /api/alerts/:id/deadline` | admin |
| `POST /api/alerts/:id/respond` | citizen / admin |
| `GET /api/stats`, `GET /api/analytics`, `GET /api/activity` | admin |

Socket events: `request:created`, `request:updated`, `request:assigned`, `requests:rescored`, `alert:broadcast`, `alert:escalated`, `checkin:updated`, `volunteer:location`, `volunteer:availability`, `volunteer:updated`, `stats:updated`, `public:stats`, `shelter:updated`, `zone:updated`, `profile:updated`, `activity:new`.

## 3-minute demo script

0. Open `/live` on a phone with no login. Broadcast an alert from the admin console and watch the phone go red with a siren.

1. **(0:00) Landing** on the laptop: the problem, live counters, three role cards.
2. **(0:20) Control room dashboard**: KPIs, the Musi flood zone, priority queue with explainable scores. Open *Raghavendra Swamy* (93, bedridden, on oxygen, silent after the last alert): score breakdown, timeline, top-3 matches ("Has boat · First aid · 1.8 km away"). Click **Auto-assign**.
3. **(0:50) Alert**: Alerts & Zones → template "Evacuate now", deadline 2 min → **Broadcast**. The citizen phone instantly shows a full-screen alert in Telugu/Hindi/English; tap **Read aloud**.
4. **(1:15)** On the citizen phone answer *Lakshmi Devi* → **I need help**, *Ravi* → **I'm safe**. The counter updates live: "32 in zone · 1 safe · 1 need help · 30 awaiting".
5. **(1:35) Volunteer phone**: the new request appears under **Nearby** → **I'll take this** → **Start** (location shared every 15 s; the citizen sees the volunteer moving) → **Reached** → choose an accessible shelter → **Evacuated**. Shelter occupancy and the citizen tracker update.
6. **(2:15)** When the deadline passes, the 30 silent people are **auto-flagged** (+30) and pop into the queue as CRITICAL. Click **Auto-assign all CRITICAL**.
7. **(2:40) Analytics & Activity log**: priority mix, status funnel, response times, volunteer leaderboard, full audit trail. Close on the citizen phone: hold **SOS** for 2 s.

## Accessibility

Tap targets ≥ 48 px, large toggle cards instead of checkboxes, English / తెలుగు / हिंदी, large-text mode, read-aloud alerts, visible keyboard focus, aria labels, `prefers-reduced-motion` respected, friendly errors with retry.
