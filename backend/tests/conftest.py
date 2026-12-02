from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest

TMP_DIR = Path(tempfile.mkdtemp(prefix="forex-lab-tests-"))

os.environ["DATABASE_PATH"] = str(TMP_DIR / "test.db")
os.environ["CANDLE_DIR"] = str(TMP_DIR / "candles")
os.environ["OANDA_ACCOUNT_ID"] = ""
os.environ["OANDA_ACCESS_TOKEN"] = ""
os.environ["OANDA_ENV"] = "practice"
os.environ["VIRTUAL_ALLOCATION_CAP"] = "1000"
os.environ["KILL_SWITCH"] = "true"
os.environ["SYNTHETIC_BARS"] = "1200"
os.environ["BOT_POLL_SECONDS"] = "3600"
os.environ["CORS_ORIGINS"] = "*"

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client
