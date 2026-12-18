#!/usr/bin/env bash
# DemoKart stays inside the container (the agent tests it at 127.0.0.1:8000); the backend is public.
set -e
python3 -m uvicorn demo_shop.app:app --host 127.0.0.1 --port 8000 --log-level warning &
exec python3 -m uvicorn server.main:app --host 0.0.0.0 --port "${PORT:-7860}" --proxy-headers --forwarded-allow-ips="*"
