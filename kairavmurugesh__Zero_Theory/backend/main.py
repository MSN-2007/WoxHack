from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .database import initialize_db
from .patient_routes import router as patient_router
from .scan_routes import router as scan_router
from .token_routes import router as token_router
from .websocket_manager import manager
from .queue_routes import router as queue_router
from .radiologist_routes import router as radiologist_router
from .audit_routes import router as audit_router
from .auth_routes import router as auth_router
from .auth import decode_access_token
import jwt

BASE_DIR = Path(__file__).parent


@asynccontextmanager
async def lifespan(app: FastAPI):
    await initialize_db()
    yield


app = FastAPI(
    title="Triax API",
    description="AI-assisted radiology triage backend",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(patient_router)
app.include_router(scan_router)
app.include_router(token_router)
app.include_router(queue_router)
app.include_router(radiologist_router)
app.include_router(audit_router)
app.include_router(auth_router)


@app.get("/")
async def root():
    return {
        "message": "Welcome to Triax API",
        "status": "online"
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}



@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: str):
    try:
        payload = decode_access_token(token)

        if payload.get("role") != "RADIOLOGIST":
            await websocket.close(code=1008)
            return

    except (jwt.InvalidTokenError, TypeError):
        await websocket.close(code=1008)
        return

    await manager.connect(websocket)

    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(websocket)
