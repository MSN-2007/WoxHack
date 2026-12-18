# RitzRL-SQD Space: the explorer site plus a read-only JSON API over the raw run files.
# Standard-library Python only: no Gradio, no Streamlit, no pip installs.
FROM python:3.12-slim

ARG REPO=AdarshJ173/ritzrl-sqd
ARG REF=main

RUN useradd -m -u 1000 user
WORKDIR /app

# Pull the site (docs/) and the raw results (results/*.json) from the public GitHub repo.
COPY fetch_data.py /tmp/fetch_data.py
RUN python /tmp/fetch_data.py "$REPO" "$REF"

COPY --chown=user server.py /app/server.py
RUN chown -R user /app
USER user
ENV PORT=7860 SITE_DIR=/app/site RESULTS_DIR=/app/results
EXPOSE 7860
HEALTHCHECK CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:7860/api/health',timeout=3)"
CMD ["python", "/app/server.py"]
