<div align="center">

<img src="assets/readme/banner.svg" alt="BreakMyApp: AI built your app. Our AI breaks it before your users do." width="100%">

<br>

<img src="https://img.shields.io/badge/Python-3.12-ffd400?style=for-the-badge&logo=python&logoColor=black&labelColor=0a0a0a" alt="Python 3.12">
<img src="https://img.shields.io/badge/Playwright-real_Chrome-ffd400?style=for-the-badge&logo=playwright&logoColor=white&labelColor=0a0a0a" alt="Playwright">
<img src="https://img.shields.io/badge/FastAPI-live_updates-ffd400?style=for-the-badge&logo=fastapi&logoColor=white&labelColor=0a0a0a" alt="FastAPI">
<img src="https://img.shields.io/badge/SQLite-storage-ffd400?style=for-the-badge&logo=sqlite&logoColor=white&labelColor=0a0a0a" alt="SQLite">

<br><br>

**An autonomous QA agent for web apps.**<br>
Give it a link. It explores your app in a real browser, tries to break it the way real people would,<br>
and reports only the bugs it can **prove**.

<br>

[Why](#why-breakmyapp) · [Features](#features) · [How it works](#how-it-works) · [Results](#results) · [Getting started](#getting-started)

</div>

<br>

<div align="center">
<img src="assets/readme/terminal.svg" alt="A BreakMyApp test run" width="92%">
</div>

<br>

## Why BreakMyApp

People now ship web apps built with AI coding tools. They look finished, but they often break the moment a real user types a negative number, double-clicks a button, submits an empty form or calls the API directly.

Most testing tools expect you to write or describe tests, set up projects and connect pipelines.<br>
**BreakMyApp asks for one thing: a link.**

## Features

<table>
<tr>
<td width="50%" valign="top">

**🔗 Zero setup**<br>
No test scripts, no configuration, no code. Paste a URL and start.

</td>
<td width="50%" valign="top">

**🗺️ Explores on its own**<br>
Maps every page, form, button, link and API endpoint within your site.

</td>
</tr>
<tr>
<td valign="top">

**🧪 Tests like real people**<br>
Four AI testers misuse your app in four different ways.

</td>
<td valign="top">

**🛡️ Proof, not opinions**<br>
A bug counts only if it happens **2 out of 2** times, each in a fresh browser.

</td>
</tr>
<tr>
<td valign="top">

**₹ Plain-English reports**<br>
Screenshot, exact steps, a replayable trace and what the bug costs you.

</td>
<td valign="top">

**🤖 Fix with your AI**<br>
A ready-made prompt for Cursor, Lovable, Bolt or any AI coding tool.

</td>
</tr>
<tr>
<td valign="top">

**🔁 One-click re-check**<br>
After a fix, the same steps are replayed. Fixed bugs turn green.

</td>
<td valign="top">

**📋 Honest coverage**<br>
Lists what it couldn't test instead of claiming everything passed.

</td>
</tr>
<tr>
<td valign="top">

**🧬 Which prompt broke your app?**<br>
Connect the project folder and each bug is traced back to the AI prompt that wrote its code, with what the prompt left out and a patched prompt.

</td>
<td valign="top">

**💉 Vaccinate your AI**<br>
One click adds a lasting rule to your AI tool's instructions file, so the same mistake isn't repeated in new features.

</td>
</tr>
<tr>
<td valign="top">

**🤝 Promise checker**<br>
Reads promises on your own pages, like "Free delivery above ₹999", and tests whether the shop keeps them.

</td>
<td valign="top">

**🎯 Prompt-guided testing**<br>
Features built from vague prompts (no limits, no checks) are attacked first.

</td>
</tr>
<tr>
<td valign="top">

**🎬 Bug reels**<br>
Every bug as a short captioned video, wide or phone-sized, made only from real frames of its proof replay.

</td>
<td valign="top">

**🔬 Extra checks**<br>
Phones and tablets, slow or no internet, accessibility, speed and security basics, listed apart from proven bugs.

</td>
</tr>
<tr>
<td valign="top">

**⚔️ Human vs AI duel**<br>
People scan a QR code and attack the demo shop from their phones while the AI does the same, on a live scoreboard.

</td>
<td valign="top">

**📼 Recorded run**<br>
If the live lab can't be reached, the dashboard replays a real recorded test and says so on every page.

</td>
</tr>
</table>

<div align="center">
<img src="assets/readme/forensics.svg" alt="Prompt forensics: the prompt that wrote the bug, what it left out, and a fixed prompt" width="100%">
<br><br>
<img src="assets/readme/duel.svg" alt="Human vs AI duel scoreboard and extra check results" width="100%">
</div>

## How it works

<div align="center">
<img src="assets/readme/flow.svg" alt="Explorer, AI testers, rule book, double-check, report" width="100%">
</div>

<p align="center"><sub>Want the full picture? Open <code>web/public/workflow.html</code> in a browser: an animated map of the agent passing work from tester to rule to proof.</sub></p>

<br>

| | Tester | What it does |
|:---:|---|---|
| 🟣 | **The Hacker** | Types unexpected values into each field: negative and huge numbers, very long text, HTML. Reuses promo codes. |
| 🔵 | **The Impatient User** | Double-clicks every submit button and counts what gets created. |
| 🩷 | **The Confused Grandparent** | Submits empty forms and puts the right data in the wrong fields. |
| 🔷 | **The Back-door Tester** | Calls the API directly with wrong types, missing fields and prices sent by the client. |

> **The AI proposes. Rules decide.**<br>
> Bugs are confirmed by fixed rules (*a total can never be negative*, *one click can never create two orders*), never by a model's opinion.

| Replays that broke the rule | Result |
|:---:|---|
| **2 of 2** | 🔴 Proven bug |
| **1 of 2** | 🟠 Needs a human look |
| **0 of 2** | ⚪ Ruled out |

<details>
<summary><b>The rule book (14 rules)</b></summary>
<br>

| Rule | Severity | A bug when… |
|---|---|---|
| Money is never negative | Critical | an amount on the page is below zero |
| Discount within subtotal | Critical | the discount is larger than the order |
| Price matches catalogue | Critical | the cart charges a different price from the catalogue |
| One click, one record | High | one action creates two orders or accounts |
| Promises kept | High | the app breaks a promise written on its own pages |
| No server crashes | High | a page answers with HTTP 500 or above |
| No API crashes | High | the API crashes on input it should reject |
| No JavaScript errors | High | the page throws an uncaught error |
| No leaked error details | High | an error shows a stack trace, a code file and line, or a raw database error |
| No HTML injection | High | text typed by a user is shown as live HTML |
| Required fields | Medium | a form is accepted with every field empty |
| No broken values | Medium | the page shows NaN, undefined or null |
| No dead links | Medium | a link leads to a missing page |
| No missing files | Low | an image or file fails to load |

</details>

**Health score** = `max(0, 100 − 25 × Critical − 10 × High − 5 × Medium − 2 × Low)`, counting proven bugs that aren't fixed yet.

## Results

BreakMyApp ships with **DemoKart**, a test shop with 13 planted real-world bugs, so results can be measured against a known answer key.

<div align="center">
<img src="assets/readme/results.svg" alt="13 of 13 planted bugs found, 0 false alarms" width="100%">
</div>

<div align="center">

<img src="https://img.shields.io/badge/bugs_found-13_%2F_13-ffd400?style=for-the-badge&labelColor=0a0a0a" alt="13 of 13 bugs found">
<img src="https://img.shields.io/badge/false_alarms-0-3ddc84?style=for-the-badge&labelColor=0a0a0a" alt="0 false alarms">
<img src="https://img.shields.io/badge/proven_twice-13_%2F_13-ff2e2e?style=for-the-badge&labelColor=0a0a0a" alt="13 of 13 proven twice">
<img src="https://img.shields.io/badge/full_test-under_4_min-f2f0e6?style=for-the-badge&labelColor=0a0a0a" alt="Under 4 minutes">

</div>

The agent never reads the answer key. Only the scoring tool uses it, after the test is finished.

<details>
<summary><b>DemoKart's 13 planted bugs</b></summary>
<br>

| ID | Bug | Severity |
|---|---|---|
| B01 | Negative quantity gives a negative total | Critical |
| B02 | API crashes for a product that doesn't exist | High |
| B03 | "Today's Deals" link leads to a missing page | Medium |
| B04 | Double-clicking "Place order" creates two orders | High |
| B05 | The same coupon can be applied again and again | Critical |
| B06 | Sign-up accepts an empty form | Medium |
| B07 | A very long review crashes the product page | High |
| B08 | A huge quantity shows "NaN" in the cart | Medium |
| B09 | Checkout with an empty cart throws a JavaScript error | High |
| B10 | API crashes when quantity is text | Medium |
| B11 | API trusts a price sent by the browser | Critical |
| B12 | A product image is missing | Low |
| B13 | The banner promises free delivery above ₹999, but delivery is charged until ₹1,499 | High |

</details>

## Getting started

**Requirements:** Python 3.12+

```bash
python -m venv .venv
.venv\Scripts\activate            # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
playwright install chromium
```

**Run a test against the demo shop**

```bash
uvicorn demo_shop.app:app --port 8000            # start DemoKart
python -m agent scan http://127.0.0.1:8000        # explore, attack, prove, report  (add --headed to watch)
python tools/score.py                             # compare the results with the planted bugs
```

**Fix and re-check**

```bash
python demo_shop/fix.py B01 B05                   # switch on fixes for two bugs
python -m agent retest                            # replay the last test's bugs: fixed ones turn green
python demo_shop/fix.py reset                     # bring every bug back
```

**Run the backend**

```bash
uvicorn server.main:app --port 8100               # API docs at http://127.0.0.1:8100/docs
```

**Run the dashboard**

```bash
cd web
npm install
npm run dev                                       # http://localhost:3000
```

The home page is a scroll-driven 3D night city built in Blender (`web/scripts/make_city.py`) that zooms into your app's district; a second version at `/landing/xray` decodes a website into its layers. After the story it shows the live DemoKart scoreboard, every working feature and the agent's workflow. Start a test, watch it live, open each bug and re-check fixes from the browser. The dashboard talks to the backend on port 8100.

**Human vs AI duel**

Run DemoKart so phones on the same Wi-Fi or hotspot can reach it, then open **/app/duel** in the dashboard:

```bash
uvicorn demo_shop.app:app --host 0.0.0.0 --port 8000
```

People scan the QR code, pick a nickname and try to break the shop while the AI tests it for the same time. DemoKart records which hidden bug each side triggered; phones are rate-limited during a duel. Bug reels need `ffmpeg` installed.

**Host the lab online**

`deploy/Dockerfile` runs the backend, the agent's real Chrome and DemoKart in one container, listening on `$PORT`.

- **Render:** `render.yaml` is a Blueprint. In Render choose **New → Blueprint**, pick this repository, and it builds and deploys the container on every push.
- **Hugging Face Space:** `.github/workflows/sync-space.yml` deploys it on every push once the repository has an `HF_SPACE` variable (`user/space-name`) and an `HF_TOKEN` secret.

Point the dashboard at the lab with `NEXT_PUBLIC_API_URL`, and allow the dashboard's address with `BMA_CORS_ORIGINS`.

In hosted mode (`BMA_HOSTED=1`) the agent tests DemoKart and public websites only. Private, loopback and cloud-internal addresses are refused, and tests run one at a time.

If the dashboard can't reach a backend, it replays a real recorded test (`web/public/recorded/`, made with `python tools/export_recording.py`) and labels every page **Recorded run**.

Each test is saved in `artifacts/missions/<id>/`, with `report.md`, `report.json`, and a screenshot and Playwright trace for every bug (`playwright show-trace trace.zip`).

<details>
<summary><b>Configuration</b></summary>
<br>

Settings come from environment variables or a `.env` file:

| Variable | Purpose |
|---|---|
| `BMA_ALLOWLIST` | Hosts the agent is allowed to visit |
| `BMA_MAX_PAGES` / `BMA_MAX_ACTIONS` / `BMA_MAX_SECONDS` | Limits for one test |
| `BMA_HEADED` | Show the browser while testing |
| `GEMINI_API_KEY` | Optional. Only rewords explanations; never decides a bug |
| `BMA_HOSTED` | `1` when running as a public service: blocks private and internal addresses |
| `BMA_CORS_ORIGINS` | Extra websites allowed to call the API (the Vercel site is allowed already) |
| `NEXT_PUBLIC_API_URL` | Dashboard: where the backend is (default `http://127.0.0.1:8100`) |

BreakMyApp works fully offline without an AI key.

</details>

<details>
<summary><b>API</b></summary>
<br>

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/missions` | Start a test |
| `GET` | `/api/missions/{id}/events` | Live progress (Server-Sent Events, resumable) |
| `GET` | `/api/missions/{id}/map` | The app map |
| `GET` | `/api/bugs` | Proven bugs |
| `POST` | `/api/bugs/{id}/retest` | Re-check one bug |
| `POST` | `/api/missions/{id}/retest-all` | Re-check every bug in a test |
| `GET` | `/api/missions/{id}/promises` | Promises found on the site and whether they were kept |
| `POST` | `/api/projects/connect` | Connect the app's project folder (local only) |
| `GET` | `/api/projects/{id}/prompt-risk` | Prompts that touched money, accounts or forms without limits |
| `GET` | `/api/bugs/{id}/birth-prompt` | The prompt that wrote the buggy code |
| `GET` / `POST` | `/api/bugs/{id}/vaccine` · `/vaccine/apply` | Preview or add a lasting rule for your AI tool |
| `GET` | `/api/bugs/{id}/reel?format=16x9` | The bug's reel (`16x9` or `9x16`) |
| `GET` | `/api/missions/{id}/labs` | Extra check results |
| `POST` | `/api/duel/start` · `/api/duel/reset` | Start or reset a Human vs AI duel |
| `GET` | `/api/duel/state` | Duel score, timer and join link |

</details>

<details>
<summary><b>Project structure</b></summary>
<br>

```
agent/          the testing agent
  scout.py        explorer: maps the app
  attacks/        the AI testers (including the promise tester)
  rules/          the rule book
  forensics/      which prompt wrote the buggy code; vaccines
  promises/       reads promises on the app's pages
  labs/           extra checks: devices, network, accessibility, speed, security
  reels/          captioned bug videos (Pillow + ffmpeg)
  verifier.py     double-checker (2 out of 2)
  reporter.py     reports, ₹ impact, fix prompts
demo_shop/      DemoKart, the test shop with planted bugs (and the duel monitor)
server/         FastAPI backend with live updates
tools/          scoring, and exporting a recorded run
deploy/         Docker image for the hosted lab
web/            Next.js: 3D landing page and dashboard (live view, app map, bugs, re-check)
  public/workflow.html   animated "how it works"
```

</details>

## Responsible use

Only test applications you own or have permission to test. BreakMyApp never leaves the site it was given.

Prompt history is read only on your own laptop, never uploaded or stored. Anything that looks like a key, password or e-mail address is hidden before a prompt is shown, and nothing is written to your project unless you click **Add rule**.

<br>

<div align="center">
<img src="assets/readme/tape.svg" alt="" width="100%">
<br><br>
<sub>Built for <b>WoxHack 2026</b> · Problem Statement 1.4: Autonomous Universal QA &amp; Testing Agent</sub>
</div>
