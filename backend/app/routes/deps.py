from __future__ import annotations

from fastapi import Request

from ..config import Settings
from ..db import Database
from ..worker import BotWorker


def get_db(request: Request) -> Database:
    return request.app.state.db


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_worker(request: Request) -> BotWorker:
    return request.app.state.worker


def get_http(request: Request):
    return request.app.state.http
