# RedRoom AI - Crawler Service

Headless Playwright crawler + FastAPI on `http://localhost:8001`.

## Install

```bash
cd crawler
python -m pip install -r requirements.txt
python -m playwright install chromium
python -m playwright install-deps chromium
```

## Run

```bash
cd crawler
python -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```

## Endpoints

- `GET /health` -> `{"status": "ok"}`
- `POST /crawl` request:
  ```json
  { "target_url": "http://example.com", "risk_checklist": ["risk-1", "risk-2"] }
  ```
  Response:
  ```json
  { "discovered_routes": ["/", "/login"], "bugs": [] }
  ```

Bug objects follow the locked `HANDOFF.md` schema:
`id`, `title`, `severity`, `type`, `replay_steps`, `evidence_log`, `screenshot_path`, `status`.

Screenshots are written to `crawler/screenshots/` and referenced as `/screenshots/<file>.png`.

## Notes

- Crawl is bounded to the same origin and a small page budget (lightweight by design).
- Captures console errors/page errors, HTTP 4xx/5xx responses, failed requests, internal links, and form actions.
