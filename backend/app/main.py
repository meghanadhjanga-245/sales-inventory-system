"""FastAPI application entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .db import Base, SessionLocal, engine
from .errors import DomainError
from .routers import auth, customers, dashboard, orders, products, settings as settings_router
from .seed import seed_database

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("app")


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    if settings.seed_demo_data:
        with SessionLocal() as db:
            if seed_database(db):
                logger.info("seeded demo data")
    logger.info("API ready on %s", "SQLite" if settings.is_sqlite else "MySQL")
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="Sales, inventory and order-approval API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=settings.cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(DomainError)
async def domain_error_handler(_: Request, exc: DomainError) -> JSONResponse:
    payload: dict = {"detail": exc.message}
    if exc.details:
        payload["details"] = exc.details
    return JSONResponse(payload, status_code=exc.status_code)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    errors = exc.errors()
    first = errors[0] if errors else {}
    location = ".".join(str(part) for part in first.get("loc", []) if part != "body")
    message = first.get("msg", "The request could not be processed.")
    return JSONResponse(
        {"detail": f"{location}: {message}" if location else message, "errors": errors},
        status_code=422,
    )


@app.get("/", tags=["meta"])
def index() -> dict:
    """Friendly landing payload so the bare service URL is not a 404."""
    return {
        "service": settings.app_name,
        "status": "ok",
        "version": "1.0.0",
        "health": "/api/health",
        "docs": "/docs",
    }


@app.get("/api/health", tags=["meta"])
def health() -> dict:
    return {"status": "ok", "database": "sqlite" if settings.is_sqlite else "mysql"}


for module in (auth, products, customers, orders, dashboard, settings_router):
    app.include_router(module.router, prefix="/api")
