from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .broker import BrokerError
from .config import get_settings
from .db import Database
from .routes import account, backtest, bot, market, settings as settings_routes, trade, ws
from .worker import BotWorker

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s — %(message)s",
)
logger = logging.getLogger("forex-lab")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    db = Database(settings.database_path)
    await db.init()
    await db.seed_bot_configs()

    http = httpx.AsyncClient(
        timeout=httpx.Timeout(25.0, connect=10.0),
        limits=httpx.Limits(max_connections=40, max_keepalive_connections=20),
    )
    worker = BotWorker(db, settings, http)

    app.state.settings = settings
    app.state.db = db
    app.state.http = http
    app.state.worker = worker

    await worker.start()
    logger.info(
        "Forex Lab %s started — db=%s env=%s kill_switch=%s",
        settings.version,
        settings.db_path,
        settings.oanda_env,
        settings.kill_switch,
    )
    try:
        yield
    finally:
        await worker.stop()
        await http.aclose()


settings = get_settings()
app = FastAPI(
    title="Forex Lab API",
    description="OANDA v20 account, virtual bankroll, backtesting, and guarded bot execution.",
    version=settings.version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(settings_routes.router)
app.include_router(account.router)
app.include_router(trade.router)
app.include_router(backtest.router)
app.include_router(bot.router)
app.include_router(market.router)
app.include_router(ws.router)


@app.exception_handler(BrokerError)
async def broker_error_handler(request: Request, exc: BrokerError):
    return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})


def _find_static_dir() -> Path | None:
    base = Path(__file__).resolve().parent
    candidates = [
        Path(settings.static_dir) if settings.static_dir else None,
        base.parent / "static",  # Docker: /app/static
        base.parent.parent / "dist",  # local repo build (repo root)
        base.parent.parent / "frontend" / "dist",  # legacy layout
        base.parent.parent / "static",
    ]
    for candidate in candidates:
        if candidate and candidate.is_dir() and (candidate / "index.html").exists():
            return candidate
    return None


STATIC_DIR = _find_static_dir()


@app.get("/", include_in_schema=False)
async def root():
    if STATIC_DIR:
        return FileResponse(STATIC_DIR / "index.html")
    return JSONResponse(
        {
            "name": "Forex Lab API",
            "version": settings.version,
            "docs": "/docs",
            "message": "Frontend bundle not found. Run `npm run build` or use the Docker image.",
        }
    )


@app.get("/{full_path:path}", include_in_schema=False)
async def spa_fallback(full_path: str):
    if full_path.startswith("api/"):
        return JSONResponse(status_code=404, content={"detail": "Not found"})
    if STATIC_DIR:
        target = (STATIC_DIR / full_path).resolve()
        try:
            target.relative_to(STATIC_DIR.resolve())
        except ValueError:
            return JSONResponse(status_code=404, content={"detail": "Not found"})
        if target.is_file():
            headers = {}
            if full_path.startswith("assets/"):
                headers["Cache-Control"] = "public, max-age=31536000, immutable"
            return FileResponse(target, headers=headers)
        return FileResponse(STATIC_DIR / "index.html")
    return JSONResponse(status_code=404, content={"detail": "Not found"})
