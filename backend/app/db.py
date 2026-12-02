from __future__ import annotations

import json
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncIterator, Iterable, Sequence

import aiosqlite
import pandas as pd

SCHEMA = """
PRAGMA journal_mode=WAL;
PRAGMA synchronous=NORMAL;

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS virtual_bankroll (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    baseline_balance REAL NOT NULL,
    baseline_nav REAL NOT NULL,
    base_cap REAL NOT NULL,
    started_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS equity_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    environment TEXT NOT NULL,
    equity REAL NOT NULL,
    balance REAL NOT NULL,
    source TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_equity_timestamp ON equity_snapshots(timestamp DESC);

CREATE TABLE IF NOT EXISTS bot_configs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    strategy TEXT NOT NULL,
    instrument TEXT NOT NULL,
    granularity TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 0,
    risk_percent REAL NOT NULL DEFAULT 1.0,
    session TEXT NOT NULL DEFAULT 'london_open',
    atr_stop_multiplier REAL NOT NULL DEFAULT 1.5,
    atr_take_profit_multiplier REAL NOT NULL DEFAULT 2.0,
    spread_pips REAL NOT NULL DEFAULT 1.0,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    instrument TEXT NOT NULL,
    direction TEXT NOT NULL,
    units REAL NOT NULL,
    entry_price REAL,
    exit_price REAL,
    stop_loss REAL,
    take_profit REAL,
    pnl REAL,
    status TEXT NOT NULL,
    reason TEXT,
    strategy TEXT,
    order_id TEXT,
    risk_amount REAL,
    margin_required REAL,
    source TEXT NOT NULL DEFAULT 'bot',
    environment TEXT NOT NULL DEFAULT 'practice',
    config_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at DESC);

CREATE TABLE IF NOT EXISTS audit_log (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    level TEXT NOT NULL,
    category TEXT NOT NULL,
    message TEXT NOT NULL,
    details TEXT
);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log(timestamp DESC);

CREATE TABLE IF NOT EXISTS candles (
    instrument TEXT NOT NULL,
    granularity TEXT NOT NULL,
    time INTEGER NOT NULL,
    open REAL NOT NULL,
    high REAL NOT NULL,
    low REAL NOT NULL,
    close REAL NOT NULL,
    volume REAL NOT NULL DEFAULT 0,
    complete INTEGER NOT NULL DEFAULT 1,
    source TEXT NOT NULL DEFAULT 'unknown',
    PRIMARY KEY (instrument, granularity, time)
);
CREATE INDEX IF NOT EXISTS idx_candles_lookup ON candles(instrument, granularity, time);

CREATE TABLE IF NOT EXISTS worker_kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime | None = None) -> str:
    return (dt or utcnow()).astimezone(timezone.utc).isoformat()


def parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value)
    except ValueError:
        return None


class Database:
    def __init__(self, path: str | Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)

    @asynccontextmanager
    async def connect(self) -> AsyncIterator[aiosqlite.Connection]:
        conn = await aiosqlite.connect(self.path)
        conn.row_factory = aiosqlite.Row
        try:
            await conn.execute("PRAGMA foreign_keys=ON")
            await conn.execute("PRAGMA busy_timeout=5000")
            yield conn
        finally:
            await conn.close()

    async def init(self) -> None:
        async with self.connect() as conn:
            await conn.executescript(SCHEMA)
            await conn.commit()

    # ── generic helpers ──────────────────────────────────────────────────────
    async def execute(self, sql: str, params: Sequence[Any] = ()) -> None:
        async with self.connect() as conn:
            await conn.execute(sql, params)
            await conn.commit()

    async def fetchone(self, sql: str, params: Sequence[Any] = ()) -> aiosqlite.Row | None:
        async with self.connect() as conn:
            cur = await conn.execute(sql, params)
            return await cur.fetchone()

    async def fetchall(self, sql: str, params: Sequence[Any] = ()) -> list[aiosqlite.Row]:
        async with self.connect() as conn:
            cur = await conn.execute(sql, params)
            return list(await cur.fetchall())

    # ── settings ─────────────────────────────────────────────────────────────
    async def get_setting(self, key: str) -> Any | None:
        row = await self.fetchone("SELECT value FROM settings WHERE key = ?", (key,))
        if not row:
            return None
        try:
            return json.loads(row["value"])
        except (TypeError, json.JSONDecodeError):
            return row["value"]

    async def set_setting(self, key: str, value: Any) -> None:
        await self.execute(
            """
            INSERT INTO settings(key, value, updated_at) VALUES(?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """,
            (key, json.dumps(value), iso()),
        )

    async def get_settings(self) -> dict[str, Any]:
        rows = await self.fetchall("SELECT key, value FROM settings")
        out: dict[str, Any] = {}
        for row in rows:
            try:
                out[row["key"]] = json.loads(row["value"])
            except (TypeError, json.JSONDecodeError):
                out[row["key"]] = row["value"]
        return out

    # ── virtual bankroll baseline ────────────────────────────────────────────
    async def get_virtual_state(self) -> aiosqlite.Row | None:
        return await self.fetchone("SELECT * FROM virtual_bankroll WHERE id = 1")

    async def set_virtual_state(
        self,
        baseline_balance: float,
        baseline_nav: float,
        base_cap: float,
        started_at: datetime | None = None,
    ) -> None:
        now = iso()
        await self.execute(
            """
            INSERT INTO virtual_bankroll(id, baseline_balance, baseline_nav, base_cap, started_at, updated_at)
            VALUES(1, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                baseline_balance = excluded.baseline_balance,
                baseline_nav = excluded.baseline_nav,
                base_cap = excluded.base_cap,
                started_at = excluded.started_at,
                updated_at = excluded.updated_at
            """,
            (baseline_balance, baseline_nav, base_cap, iso(started_at), now),
        )

    # ── equity snapshots ─────────────────────────────────────────────────────
    async def record_equity_snapshot(
        self,
        environment: str,
        equity: float,
        balance: float,
        source: str,
        min_interval_seconds: int = 60,
    ) -> None:
        now = utcnow()
        row = await self.fetchone(
            "SELECT timestamp FROM equity_snapshots ORDER BY id DESC LIMIT 1"
        )
        if row:
            last = parse_dt(row["timestamp"])
            if last and (now - last).total_seconds() < min_interval_seconds:
                return
        await self.execute(
            """
            INSERT INTO equity_snapshots(timestamp, environment, equity, balance, source)
            VALUES(?, ?, ?, ?, ?)
            """,
            (iso(now), environment, float(equity), float(balance), source),
        )

    async def list_equity_snapshots(self, since: datetime, limit: int = 2000) -> list[aiosqlite.Row]:
        return await self.fetchall(
            "SELECT * FROM equity_snapshots WHERE timestamp >= ? ORDER BY timestamp ASC LIMIT ?",
            (iso(since), max(2, min(limit, 5000))),
        )

    async def clear_equity_snapshots(self) -> None:
        await self.execute("DELETE FROM equity_snapshots")

    # ── bot configs ──────────────────────────────────────────────────────────
    async def list_bot_configs(self) -> list[aiosqlite.Row]:
        return await self.fetchall("SELECT * FROM bot_configs ORDER BY name")

    async def get_bot_config(self, config_id: str) -> aiosqlite.Row | None:
        return await self.fetchone("SELECT * FROM bot_configs WHERE id = ?", (config_id,))

    async def save_bot_config(self, data: dict[str, Any]) -> None:
        await self.execute(
            """
            INSERT INTO bot_configs(
                id, name, strategy, instrument, granularity, enabled, risk_percent,
                session, atr_stop_multiplier, atr_take_profit_multiplier, spread_pips, updated_at
            ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                name = excluded.name,
                strategy = excluded.strategy,
                instrument = excluded.instrument,
                granularity = excluded.granularity,
                enabled = excluded.enabled,
                risk_percent = excluded.risk_percent,
                session = excluded.session,
                atr_stop_multiplier = excluded.atr_stop_multiplier,
                atr_take_profit_multiplier = excluded.atr_take_profit_multiplier,
                spread_pips = excluded.spread_pips,
                updated_at = excluded.updated_at
            """,
            (
                data["id"],
                data["name"],
                data["strategy"],
                data["instrument"],
                data["granularity"],
                1 if data.get("enabled") else 0,
                float(data.get("risk_percent", 1.0)),
                data.get("session", "london_open"),
                float(data.get("atr_stop_multiplier", 1.5)),
                float(data.get("atr_take_profit_multiplier", 2.0)),
                float(data.get("spread_pips", 1.0)),
                iso(),
            ),
        )

    async def seed_bot_configs(self) -> None:
        row = await self.fetchone("SELECT COUNT(*) AS n FROM bot_configs")
        if row and row["n"] > 0:
            return
        seeds = [
            {
                "id": "cfg-session-breakout",
                "name": "London Breakout · EUR/USD",
                "strategy": "session_breakout",
                "instrument": "EUR_USD",
                "granularity": "M15",
                "enabled": False,
                "risk_percent": 1.0,
                "session": "london_open",
                "atr_stop_multiplier": 1.5,
                "atr_take_profit_multiplier": 2.0,
                "spread_pips": 1.0,
            },
            {
                "id": "cfg-ema-rsi",
                "name": "EMA + RSI Pullback · GBP/USD",
                "strategy": "ema_rsi_pullback",
                "instrument": "GBP_USD",
                "granularity": "H1",
                "enabled": False,
                "risk_percent": 0.75,
                "session": "london_ny_overlap",
                "atr_stop_multiplier": 1.8,
                "atr_take_profit_multiplier": 2.4,
                "spread_pips": 1.3,
            },
            {
                "id": "cfg-bollinger",
                "name": "Bollinger Reversion · USD/JPY",
                "strategy": "bollinger_mean_reversion",
                "instrument": "USD_JPY",
                "granularity": "H1",
                "enabled": False,
                "risk_percent": 0.5,
                "session": "all",
                "atr_stop_multiplier": 1.2,
                "atr_take_profit_multiplier": 1.6,
                "spread_pips": 1.1,
            },
        ]
        for seed in seeds:
            await self.save_bot_config(seed)

    # ── orders / audit ───────────────────────────────────────────────────────
    async def insert_order(self, order: dict[str, Any]) -> None:
        now = iso()
        await self.execute(
            """
            INSERT INTO orders(
                id, created_at, updated_at, instrument, direction, units, entry_price, exit_price,
                stop_loss, take_profit, pnl, status, reason, strategy, order_id, risk_amount,
                margin_required, source, environment, config_id
            ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                order["id"],
                order.get("created_at", now),
                now,
                order["instrument"],
                order["direction"],
                float(order["units"]),
                order.get("entry_price"),
                order.get("exit_price"),
                order.get("stop_loss"),
                order.get("take_profit"),
                order.get("pnl"),
                order.get("status", "submitted"),
                order.get("reason"),
                order.get("strategy"),
                order.get("order_id"),
                order.get("risk_amount"),
                order.get("margin_required"),
                order.get("source", "bot"),
                order.get("environment", "practice"),
                order.get("config_id"),
            ),
        )

    async def update_order(self, order_id: str, fields: dict[str, Any]) -> None:
        if not fields:
            return
        allowed = {
            "entry_price",
            "exit_price",
            "stop_loss",
            "take_profit",
            "pnl",
            "status",
            "reason",
            "order_id",
            "risk_amount",
            "margin_required",
        }
        sets = []
        values: list[Any] = []
        for key, value in fields.items():
            if key in allowed:
                sets.append(f"{key} = ?")
                values.append(value)
        if not sets:
            return
        sets.append("updated_at = ?")
        values.append(iso())
        values.append(order_id)
        await self.execute(f"UPDATE orders SET {', '.join(sets)} WHERE id = ?", values)

    async def list_orders(self, limit: int = 200) -> list[aiosqlite.Row]:
        return await self.fetchall(
            "SELECT * FROM orders ORDER BY created_at DESC LIMIT ?", (max(1, min(limit, 2000)),)
        )

    async def insert_audit(
        self,
        event_id: str,
        level: str,
        category: str,
        message: str,
        details: dict[str, Any] | None = None,
    ) -> None:
        await self.execute(
            "INSERT INTO audit_log(id, timestamp, level, category, message, details) VALUES(?, ?, ?, ?, ?, ?)",
            (event_id, iso(), level, category, message, json.dumps(details or {})),
        )

    async def list_audit(self, limit: int = 200) -> list[aiosqlite.Row]:
        return await self.fetchall(
            "SELECT * FROM audit_log ORDER BY timestamp DESC LIMIT ?", (max(1, min(limit, 2000)),)
        )

    # ── candles ──────────────────────────────────────────────────────────────
    async def upsert_candles(self, df: pd.DataFrame, instrument: str, granularity: str, source: str) -> int:
        if df.empty:
            return 0
        frame = df.copy()
        if not isinstance(frame.index, pd.DatetimeIndex):
            raise ValueError("candle frame must have a DatetimeIndex")
        if frame.index.tz is None:
            frame.index = frame.index.tz_localize("UTC")
        else:
            frame.index = frame.index.tz_convert("UTC")
        rows: list[tuple[Any, ...]] = []
        for ts, row in frame.iterrows():
            rows.append(
                (
                    instrument,
                    granularity,
                    int(ts.timestamp()),
                    float(row["open"]),
                    float(row["high"]),
                    float(row["low"]),
                    float(row["close"]),
                    float(row.get("volume", 0) or 0),
                    1 if bool(row.get("complete", True)) else 0,
                    source,
                )
            )
        async with self.connect() as conn:
            await conn.executemany(
                """
                INSERT INTO candles(instrument, granularity, time, open, high, low, close, volume, complete, source)
                VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(instrument, granularity, time) DO UPDATE SET
                    open = excluded.open, high = excluded.high, low = excluded.low,
                    close = excluded.close, volume = excluded.volume,
                    complete = excluded.complete, source = excluded.source
                """,
                rows,
            )
            await conn.commit()
        return len(rows)

    async def candles_df(self, instrument: str, granularity: str) -> pd.DataFrame:
        rows = await self.fetchall(
            """
            SELECT time, open, high, low, close, volume, complete, source
            FROM candles WHERE instrument = ? AND granularity = ? ORDER BY time
            """,
            (instrument, granularity),
        )
        if not rows:
            return pd.DataFrame(columns=["open", "high", "low", "close", "volume", "complete", "source"])
        df = pd.DataFrame([dict(r) for r in rows])
        df["time"] = pd.to_datetime(df["time"], unit="s", utc=True)
        return df.set_index("time")

    async def candle_stats(self) -> list[aiosqlite.Row]:
        return await self.fetchall(
            """
            SELECT c.instrument, c.granularity, COUNT(*) AS rows, MAX(c.time) AS latest,
                   (SELECT source FROM candles s
                    WHERE s.instrument = c.instrument AND s.granularity = c.granularity
                    ORDER BY s.time DESC LIMIT 1) AS source
            FROM candles c
            GROUP BY c.instrument, c.granularity
            ORDER BY c.instrument, c.granularity
            """
        )

    async def candle_count(self) -> int:
        row = await self.fetchone("SELECT COUNT(*) AS n FROM candles")
        return int(row["n"]) if row else 0

    # ── worker key/value ─────────────────────────────────────────────────────
    async def kv_get(self, key: str) -> Any | None:
        row = await self.fetchone("SELECT value FROM worker_kv WHERE key = ?", (key,))
        if not row:
            return None
        try:
            return json.loads(row["value"])
        except (TypeError, json.JSONDecodeError):
            return row["value"]

    async def kv_set(self, key: str, value: Any) -> None:
        await self.execute(
            """
            INSERT INTO worker_kv(key, value, updated_at) VALUES(?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
            """,
            (key, json.dumps(value), iso()),
        )
