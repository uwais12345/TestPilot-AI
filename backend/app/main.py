"""FastAPI application entry point for TestPilot AI Phase 1."""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.routes.api import router as api_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize SQLite tables and workspace root on startup."""
    init_db()
    settings.workspaces_path.mkdir(parents=True, exist_ok=True)
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="TestPilot AI - Self-Learning AI System for Intelligent Software Testing and Bug Detection",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)

app.include_router(api_router)
