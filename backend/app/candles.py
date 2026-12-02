from __future__ import annotations

import hashlib
import math
import time
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd

from .broker import BrokerBase, BrokerError
from .config import Settings
from .db import Database
from .instruments import SUPPORTED_INSTRUMENTS, get_spec, synthetic_price

GRANULARITIES = ["M15", "H1", "H4"]
GRANULARITY_FREQ = {"M15": "15min", "H1": "1h", "H4": "4h"}
GRANULARITY_SECONDS = {"M15": 900, "H1": 3600, "H4": 14400}
STALE_SECONDS = {"M15": 3 * 3600, "H1": 12 * 3600, "H4": 48 * 3600}
BASE_VOL = {"M15": 0.00050, "H1": 0.00105, "H4": 0.0021}


@dataclass
class CandleLoad:
    df: pd.DataFrame
    source: str
    cached: bool
    instrument: str
    granularity: str


def _require(columns: list[str]) -> None:
    if not columns:
        return


def parquet_path(settings: Settings, instrument: str, granularity: str) -> Path:
    return settings.candles_path / f"{instrument}_{granularity}.parquet"


def _read_csv_fallback(settings: Settings, instrument: str, granularity: str) -> pd.DataFrame | None:
    path = settings.candles_path / f"{instrument}_{granularity}.csv"
    if not path.exists():
        return None
    try:
        df = pd.read_csv(path)
    except Exception:
        return None
    if df.empty:
        return None
    time_col = next(
        (c for c in ("time", "Time", "datetime", "date", "Date") if c in df.columns), None
    )
    if not time_col:
        return None
    df[time_col] = pd.to_datetime(df[time_col], utc=True, errors="coerce")
    df = df.dropna(subset=[time_col]).set_index(time_col)
    rename = {
        "Open": "open",
        "High": "high",
        "Low": "low",
        "Close": "close",
        "Volume": "volume",
    }
    df = df.rename(columns=rename)
    needed = {"open", "high", "low", "close"}
    if not needed.issubset(df.columns):
        return None
    if "volume" not in df.columns:
        df["volume"] = 0.0
    df = df[["open", "high", "low", "close", "volume"]].astype(float)
    df["complete"] = True
    return df.sort_index()


def _seed(instrument: str, granularity: str) -> int:
    digest = hashlib.sha256(f"{instrument}:{granularity}:v2".encode()).hexdigest()
    return int(digest[:16], 16) % (2**32)


def generate_synthetic(
    instrument: str,
    granularity: str,
    bars: int = 6000,
    end: datetime | None = None,
) -> pd.DataFrame:
    spec = get_spec(instrument)
    freq = GRANULARITY_FREQ[granularity]
    if end is None:
        end = datetime.now(timezone.utc)
    end_ts = pd.Timestamp(end).tz_convert("UTC").floor(freq) - pd.Timedelta(freq)
    index = pd.date_range(end=end_ts, periods=bars, freq=freq, tz="UTC")
    rng = np.random.default_rng(_seed(instrument, granularity))

    start_price = synthetic_price(instrument, (index[0] - timedelta(days=9)).timestamp())
    vol = BASE_VOL[granularity]
    hours = index.hour.to_numpy()
    session_factor = np.where(
        (hours >= 7) & (hours < 17), 1.45, np.where(hours < 5, 0.50, 0.90)
    )
    # Slow multi-week regimes plus intraday trend to give strategies something to trade.
    regime = np.sin(np.linspace(0, 6 * math.pi, bars)) * vol * 0.16
    drift = np.sin(np.linspace(0, 22 * math.pi, bars)) * vol * 0.06
    returns = rng.normal(0.0, vol * session_factor, bars) + regime + drift
    close = start_price * np.exp(np.cumsum(returns))
    open_ = np.concatenate([[start_price], close[:-1]])
    spread = spec.default_spread_pips * spec.pip_size
    wick = np.abs(rng.normal(0.0, spread * 1.4, bars))
    high = np.maximum(open_, close) + wick
    low = np.minimum(open_, close) - np.abs(rng.normal(0.0, spread * 1.4, bars))
    volume = rng.integers(120, 2400, bars).astype(float)

    df = pd.DataFrame(
        {
            "open": open_,
            "high": high,
            "low": low,
            "close": close,
            "volume": volume,
        },
        index=index,
    )
    for col in ("open", "high", "low", "close"):
        df[col] = df[col].round(spec.display_precision)
    df = df[df["high"] >= df[["open", "close", "low"]].max(axis=1)]
    df["complete"] = True
    return df


def _save_parquet(settings: Settings, instrument: str, granularity: str, df: pd.DataFrame) -> None:
    if df.empty:
        return
    try:
        settings.candles_path.mkdir(parents=True, exist_ok=True)
        df.to_parquet(parquet_path(settings, instrument, granularity), compression="zstd")
    except Exception:
        # Parquet is an optional accelerator; SQLite remains the source of truth.
        pass


def _try_parquet_load(settings: Settings, instrument: str, granularity: str) -> pd.DataFrame | None:
    path = parquet_path(settings, instrument, granularity)
    if not path.exists():
        return None
    try:
        df = pd.read_parquet(path)
        if df.empty:
            return None
        if not isinstance(df.index, pd.DatetimeIndex):
            return None
        if df.index.tz is None:
            df.index = df.index.tz_localize("UTC")
        return df
    except Exception:
        return None


async def load_candles(
    broker: BrokerBase,
    db: Database,
    settings: Settings,
    instrument: str,
    granularity: str,
    *,
    force: bool = False,
) -> CandleLoad:
    if instrument not in SUPPORTED_INSTRUMENTS:
        raise ValueError(f"Unsupported instrument: {instrument}")
    if granularity not in GRANULARITIES:
        raise ValueError(f"Unsupported granularity: {granularity}")

    df = await db.candles_df(instrument, granularity)
    source = str(df["source"].iloc[-1]) if not df.empty and "source" in df.columns else "sqlite"
    cached = False

    if df.empty:
        parquet_df = _try_parquet_load(settings, instrument, granularity)
        if parquet_df is not None:
            await db.upsert_candles(parquet_df, instrument, granularity, "parquet")
            df = await db.candles_df(instrument, granularity)
            source = "parquet"

    latest = df.index.max() if not df.empty else None
    now = datetime.now(timezone.utc)
    fresh = (
        latest is not None
        and (now - latest.to_pydatetime()) < timedelta(seconds=STALE_SECONDS[granularity])
        # Never serve demo/CSV data to a live-configured account.
        and (not broker.is_live or source in {"oanda", "parquet", "sqlite"})
    )
    if not force and len(df) >= 500 and fresh:
        return CandleLoad(df=df, source=source, cached=True, instrument=instrument, granularity=granularity)

    if broker.is_live:
        try:
            fetched = await broker.candles(instrument, granularity, count=5000)
            if not fetched.empty:
                fetched = fetched[fetched["complete"] != False]  # noqa: E712
                await db.upsert_candles(fetched, instrument, granularity, "oanda")
                merged = await db.candles_df(instrument, granularity)
                _save_parquet(settings, instrument, granularity, merged)
                return CandleLoad(
                    df=merged,
                    source="oanda",
                    cached=False,
                    instrument=instrument,
                    granularity=granularity,
                )
        except BrokerError as exc:
            if not df.empty:
                return CandleLoad(
                    df=df,
                    source=source,
                    cached=True,
                    instrument=instrument,
                    granularity=granularity,
                )
            source = f"oanda-error:{exc}"

    csv_df = _read_csv_fallback(settings, instrument, granularity)
    if csv_df is not None and (force or df.empty):
        await db.upsert_candles(csv_df, instrument, granularity, "csv")
        merged = await db.candles_df(instrument, granularity)
        _save_parquet(settings, instrument, granularity, merged)
        return CandleLoad(
            df=merged,
            source="csv",
            cached=False,
            instrument=instrument,
            granularity=granularity,
        )

    if df.empty or force:
        generated = generate_synthetic(
            instrument, granularity, bars=settings.synthetic_bars
        )
        await db.upsert_candles(generated, instrument, granularity, "synthetic")
        merged = await db.candles_df(instrument, granularity)
        _save_parquet(settings, instrument, granularity, merged)
        return CandleLoad(
            df=merged,
            source="synthetic",
            cached=False,
            instrument=instrument,
            granularity=granularity,
        )

    return CandleLoad(df=df, source=source, cached=True, instrument=instrument, granularity=granularity)


async def cache_status(db: Database, settings: Settings) -> list[dict]:
    rows = await db.candle_stats()
    by_key = {(r["instrument"], r["granularity"]): r for r in rows}
    out = []
    now = datetime.now(timezone.utc)
    for instrument in SUPPORTED_INSTRUMENTS:
        for granularity in GRANULARITIES:
            row = by_key.get((instrument, granularity))
            latest = (
                datetime.fromtimestamp(row["latest"], tz=timezone.utc)
                if row and row["latest"] is not None
                else None
            )
            stale = (
                True
                if latest is None
                else (now - latest) > timedelta(seconds=STALE_SECONDS[granularity])
            )
            path = parquet_path(settings, instrument, granularity)
            out.append(
                {
                    "instrument": instrument,
                    "granularity": granularity,
                    "rows": int(row["rows"]) if row else 0,
                    "latest": latest,
                    "source": row["source"] if row and row["source"] else "missing",
                    "stale": stale,
                    "parquet_bytes": path.stat().st_size if path.exists() else 0,
                }
            )
    return out
