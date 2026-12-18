"""Vercel Python Serverless Function entrypoint wrapping the FastAPI backend."""

from fastapi import FastAPI
from backend.main import app as backend_app, lifespan

app = FastAPI(title="MoneyTrail Vercel API", lifespan=lifespan)
app.mount("/api", backend_app)
