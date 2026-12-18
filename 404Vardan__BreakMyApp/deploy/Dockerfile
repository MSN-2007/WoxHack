# BreakMyApp lab: backend + agent (real Chrome) + DemoKart in one container (Render or a Hugging Face Space; listens on $PORT).
FROM mcr.microsoft.com/playwright/python:v1.66.0-noble

ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 HOME=/home/user \
    BMA_HOSTED=1 BMA_ALLOWLIST=127.0.0.1,localhost \
    BMA_DB_PATH=/app/data/breakmyapp.db BMA_ARTIFACT_DIR=/app/data/artifacts

WORKDIR /app
COPY requirements.txt .
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
RUN pip install --break-system-packages -r requirements.txt playwright==1.66.0
RUN (id -u 1000 >/dev/null 2>&1 || useradd -m -u 1000 user) \
    && mkdir -p /home/user /app/data && chown -R 1000:1000 /app /home/user
COPY --chown=1000:1000 . .
USER 1000

EXPOSE 7860
CMD ["bash", "deploy/start.sh"]
