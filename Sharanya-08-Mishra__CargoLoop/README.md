# CargoLoop

**No wasted miles. No lost cargo.**

Built for **WOXHACK 2026** by **Team Techx** — **PS_ID: 3.1** (*Unused Transport Capacity and Reverse Logistics*, with integrated innovation from *3.3 — Lost and Misrouted Cargo Recovery*).

---

## 1. Key Features

### Three Synchronized Role-Specific Dashboards (`Customer | Company | Transporter`)
- **Customer Dashboard**: My Orders, individual package tracking IDs, assigned vehicle, 7-stage delivery progress, custody history, live animated India tracking map, missing/damaged reporting, and 6-digit **OTP delivery verification**.
- **Company Dashboard**: Register products/shipments with photos, **Smart Cargo Matching Engine**, multi-business cargo pooling, **Reverse Logistics Marketplace** (7 categories with hazardous-material guardrails), QR identity generation, and cost/CO₂ savings.
- **Transporter Dashboard**: Fleet & capacity management, **Journey Intelligence Engine**, **Logistics Digital Twin Simulation Lab** (5 isolated disruption scenarios), QR scanner & loading gate with **wrong-vehicle misrouting prevention**, **Cargo Recovery Centre**, and **Corridor Map**.
- **Internal Admin Control Tower**: Protected internal `Ops` view with live sustainability analytics, corridor utilization charts, and security incident management.

### Differentiating Intelligence & Security
- **Journey Intelligence Engine**: Rule-based predictive return-load forecasting, multi-business cargo pooling, visual capacity allocation bar, advanced cargo compatibility checks (refrigeration, fragile/stackability, food/chemical separation, hazardous restrictions), and dynamic multi-stop profitability (`Profit = Revenue − (Diesel + Handling)`).
- **Logistics Digital Twin & Emergency Load Redistribution**: Isolated simulation of vehicle breakdown, highway closure, shipment cancellation, surge demand, and delayed pickup, plus QR-verified emergency package transfer preserving full custody history.
- **Individual Package QR Security & Wrong-Vehicle Detection**: Privacy-safe QR codes (ID only), camera + manual scanner, and instant HTTP `409` loading rejection when a package is scanned onto the wrong truck (e.g., `EM-PKG-0042` assigned to `TRK-102` blocked from `TRK-108`).
- **Authentic GeoJSON Animated India Map**: Locally stored Survey of India–aligned `india-states.geojson` rendered via Leaflet with 11 real lat/lng hubs, NH-44/NH-48/NH-65/Expressway highway geometry, rotated miniature SVG delivery trucks, National/Journey views, and 10-beat presentation controls (clearly labelled simulated GPS).
- **CargoPilot (Gemini AI Assistant)**: Powered by `@google/genai` (`gemini-2.5-flash`) via `POST /api/chat`, grounded strictly in live role-scoped SQLite data and CargoLoop algorithms.

---

## 2. Running Locally in VS Code

1. Open `C:\Users\tosha\OneDrive\Documents\Hackathon\CargoLoop` in VS Code.
2. Install dependencies:
   ```bash
   npm run install:all
   ```
3. *(Optional, for live Gemini AI in CargoPilot)* Copy `backend/.env.example` to `backend/.env` and add your key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key
   GEMINI_MODEL=gemini-2.5-flash
   PORT=4000
   ```
4. Start the Backend API (Terminal 1):
   ```bash
   npm run dev:backend
   ```
   Runs at `http://localhost:4000` with SQLite persistence at `backend/data/cargoloop.db`.
5. Start the Frontend App (Terminal 2):
   ```bash
   npm run dev:frontend
   ```
   Runs at `http://localhost:5173`.
