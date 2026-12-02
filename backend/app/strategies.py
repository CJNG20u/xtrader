from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import numpy as np
import pandas as pd
from backtesting import Strategy

STRATEGY_IDS = ["session_breakout", "ema_rsi_pullback", "bollinger_mean_reversion"]

SESSION_HOURS: dict[str, tuple[int, int]] = {
    "london_open": (7, 12),
    "london_ny_overlap": (12, 17),
    "all": (0, 22),
}

STRATEGY_REGISTRY: dict[str, dict[str, Any]] = {
    "session_breakout": {
        "name": "Session Breakout",
        "description": (
            "Asian range (00:00–07:00 UTC) breakout during the London open or "
            "London/New York overlap, with ATR stop-loss and take-profit."
        ),
        "default_params": {"atr_stop_multiplier": 1.5, "atr_take_profit_multiplier": 2.0},
        "sessions": ["london_open", "london_ny_overlap", "all"],
    },
    "ema_rsi_pullback": {
        "name": "EMA Trend + RSI Pullback",
        "description": (
            "Trades with the EMA(20/50) trend after an RSI(14) pullback into "
            "the trend, filtered to London / New York session hours."
        ),
        "default_params": {"atr_stop_multiplier": 1.8, "atr_take_profit_multiplier": 2.4},
        "sessions": ["london_open", "london_ny_overlap", "all"],
    },
    "bollinger_mean_reversion": {
        "name": "Bollinger Mean Reversion",
        "description": (
            "Fades Bollinger(20, 2σ) extremes confirmed by RSI, targeting the "
            "middle band with ATR risk controls."
        ),
        "default_params": {"atr_stop_multiplier": 1.2, "atr_take_profit_multiplier": 1.6},
        "sessions": ["london_open", "london_ny_overlap", "all"],
    },
}


def _rsi(close: pd.Series, length: int = 14) -> pd.Series:
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(alpha=1 / length, adjust=False, min_periods=length).mean()
    avg_loss = loss.ewm(alpha=1 / length, adjust=False, min_periods=length).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    return (100 - (100 / (1 + rs))).fillna(50.0)


def _atr(df: pd.DataFrame, length: int = 14) -> pd.Series:
    prev_close = df["close"].shift(1)
    tr = pd.concat(
        [
            df["high"] - df["low"],
            (df["high"] - prev_close).abs(),
            (df["low"] - prev_close).abs(),
        ],
        axis=1,
    ).max(axis=1)
    return tr.ewm(alpha=1 / length, adjust=False, min_periods=length).mean()


def session_mask(index: pd.DatetimeIndex, session: str) -> pd.Series:
    start, end = SESSION_HOURS.get(session, SESSION_HOURS["london_open"])
    hours = index.hour
    return pd.Series((hours >= start) & (hours < end), index=index)


def prepare_indicators(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    rename = {"Open": "open", "High": "high", "Low": "low", "Close": "close", "Volume": "volume"}
    out = out.rename(columns={k: v for k, v in rename.items() if k in out.columns})
    out = out.dropna(subset=["open", "high", "low", "close"]).sort_index()
    close = out["close"].astype(float)
    out["ema_fast"] = close.ewm(span=20, adjust=False, min_periods=20).mean()
    out["ema_slow"] = close.ewm(span=50, adjust=False, min_periods=50).mean()
    out["rsi"] = _rsi(close, 14)
    out["atr"] = _atr(out, 14)
    out["bb_mid"] = close.rolling(20, min_periods=20).mean()
    out["bb_std"] = close.rolling(20, min_periods=20).std(ddof=0)
    out["bb_upper"] = out["bb_mid"] + 2 * out["bb_std"]
    out["bb_lower"] = out["bb_mid"] - 2 * out["bb_std"]
    out["prev_close"] = close.shift(1)
    out["prev_rsi"] = out["rsi"].shift(1)
    out["prev_ema_fast"] = out["ema_fast"].shift(1)
    out["prev_ema_slow"] = out["ema_slow"].shift(1)

    day_key = pd.Series(out.index.floor("D"), index=out.index)
    pre_london = out.index.hour < 7
    out["asian_high"] = (
        out["high"].where(pre_london).groupby(day_key).transform("max")
    )
    out["asian_low"] = (
        out["low"].where(pre_london).groupby(day_key).transform("min")
    )
    return out


def enrich_signals(df: pd.DataFrame, strategy: str, session: str) -> pd.DataFrame:
    out = prepare_indicators(df)
    if strategy not in STRATEGY_REGISTRY:
        raise ValueError(f"Unknown strategy: {strategy}")
    if session not in SESSION_HOURS:
        raise ValueError(f"Unknown session: {session}")

    active = session_mask(out.index, session)
    start_hour, end_hour = SESSION_HOURS[session]
    hours = pd.Series(out.index.hour, index=out.index)
    valid = out["atr"].notna() & (out["atr"] > 0)

    out["entry_long"] = False
    out["entry_short"] = False
    out["exit_long"] = False
    out["exit_short"] = False
    out["session_active"] = active

    if strategy == "session_breakout":
        long_signal = (
            active
            & valid
            & (out["close"] > out["asian_high"])
            & (out["prev_close"] <= out["asian_high"])
        )
        short_signal = (
            active
            & valid
            & (out["close"] < out["asian_low"])
            & (out["prev_close"] >= out["asian_low"])
        )
        out["entry_long"] = long_signal.fillna(False)
        out["entry_short"] = short_signal.fillna(False)
        out["exit_long"] = ((hours >= end_hour) | (out["close"] < out["asian_low"])).fillna(False)
        out["exit_short"] = ((hours >= end_hour) | (out["close"] > out["asian_high"])).fillna(False)

    elif strategy == "ema_rsi_pullback":
        trend_up = out["ema_fast"] > out["ema_slow"]
        trend_down = out["ema_fast"] < out["ema_slow"]
        out["entry_long"] = (
            active
            & valid
            & trend_up
            & (out["prev_rsi"] <= 45)
            & (out["rsi"] > 45)
            & (out["close"] > out["ema_fast"])
        ).fillna(False)
        out["entry_short"] = (
            active
            & valid
            & trend_down
            & (out["prev_rsi"] >= 55)
            & (out["rsi"] < 55)
            & (out["close"] < out["ema_fast"])
        ).fillna(False)
        out["exit_long"] = (out["ema_fast"] < out["ema_slow"]).fillna(False)
        out["exit_short"] = (out["ema_fast"] > out["ema_slow"]).fillna(False)

    elif strategy == "bollinger_mean_reversion":
        out["entry_long"] = (
            active & valid & (out["close"] < out["bb_lower"]) & (out["rsi"] < 30)
        ).fillna(False)
        out["entry_short"] = (
            active & valid & (out["close"] > out["bb_upper"]) & (out["rsi"] > 70)
        ).fillna(False)
        out["exit_long"] = (out["close"] >= out["bb_mid"]).fillna(False)
        out["exit_short"] = (out["close"] <= out["bb_mid"]).fillna(False)

    out["session_start_hour"] = start_hour
    out["session_end_hour"] = end_hour
    return out


def latest_signal(df: pd.DataFrame, strategy: str, session: str) -> dict[str, Any] | None:
    if len(df) < 60:
        return None
    enriched = enrich_signals(df, strategy, session)
    row = enriched.iloc[-1]
    if not bool(row.get("session_active", False)):
        return None
    if not np.isfinite(row.get("atr", np.nan)) or float(row["atr"]) <= 0:
        return None
    action: str | None = None
    if bool(row.get("entry_long", False)):
        action = "buy"
    elif bool(row.get("entry_short", False)):
        action = "sell"
    if action is None:
        return None
    return {
        "action": action,
        "time": row.name.to_pydatetime() if isinstance(row.name, pd.Timestamp) else str(row.name),
        "price": float(row["close"]),
        "atr": float(row["atr"]),
        "rsi": float(row["rsi"]),
        "emaFast": float(row["ema_fast"]),
        "emaSlow": float(row["ema_slow"]),
    }


def live_exit_signal(df: pd.DataFrame, strategy: str, session: str, side: str) -> bool:
    if len(df) < 60:
        return False
    enriched = enrich_signals(df, strategy, session)
    row = enriched.iloc[-1]
    if side.lower() == "long":
        return bool(row.get("exit_long", False))
    return bool(row.get("exit_short", False))


class ForexStrategyBase(Strategy):
    """Shared ATR risk sizing and signal execution for backtesting.py."""

    cfg: dict[str, Any] = {}

    def init(self) -> None:
        frame = self.data.df
        self._i = frame["i"].to_numpy()
        self._close = frame["Close"].to_numpy(dtype=float)
        self._atr = frame["atr"].to_numpy(dtype=float)
        self._entry_long = frame["entry_long"].to_numpy(dtype=bool)
        self._entry_short = frame["entry_short"].to_numpy(dtype=bool)
        self._exit_long = frame["exit_long"].to_numpy(dtype=bool)
        self._exit_short = frame["exit_short"].to_numpy(dtype=bool)

    def _units_for_risk(self, price: float, stop_distance: float) -> int:
        if stop_distance <= 0 or not math.isfinite(stop_distance):
            return 0
        risk_amount = self.equity * float(self.cfg.get("risk_percent", 1.0)) / 100.0
        raw_units = risk_amount / stop_distance
        leverage = float(self.cfg.get("leverage", 30.0))
        max_units = self.equity * leverage / max(price, 1e-9)
        return max(0, int(math.floor(min(raw_units, max_units))))

    def next(self) -> None:
        # backtesting.py slices self.data to the current bar, so the active
        # index is always the last element of the (growing) data window.
        i = len(self.data) - 1
        price = float(self._close[i])
        if not math.isfinite(price):
            return
        if self.position:
            is_long = bool(self.position.is_long)
            if (is_long and bool(self._exit_long[i])) or (not is_long and bool(self._exit_short[i])):
                self.position.close()
            return

        atr = float(self._atr[i])
        if not math.isfinite(atr) or atr <= 0:
            return
        stop_distance = atr * float(self.cfg.get("atr_stop_multiplier", 1.5))
        take_distance = atr * float(self.cfg.get("atr_take_profit_multiplier", 2.0))
        if stop_distance <= 0 or take_distance <= 0:
            return

        if bool(self._entry_long[i]):
            units = self._units_for_risk(price, stop_distance)
            if units >= 1:
                self.buy(size=units, sl=price - stop_distance, tp=price + take_distance)
        elif bool(self._entry_short[i]):
            units = self._units_for_risk(price, stop_distance)
            if units >= 1:
                self.sell(size=units, sl=price + stop_distance, tp=price - take_distance)


@dataclass
class PhaseResult:
    stats: dict[str, Any]
    equity: pd.DataFrame
    trades: pd.DataFrame
    starting_cash_native: float


def run_backtest_phase(
    enriched: pd.DataFrame,
    *,
    strategy: str,
    risk_percent: float,
    atr_stop_multiplier: float,
    atr_take_profit_multiplier: float,
    leverage: float,
    starting_cash_native: float,
    spread_pips: float,
    pip_size: float,
) -> PhaseResult:
    from backtesting import Backtest

    frame = enriched.copy()
    frame["i"] = np.arange(len(frame))
    frame = frame.drop(columns=["source", "complete"], errors="ignore")
    frame = frame.rename(
        columns={"open": "Open", "high": "High", "low": "Low", "close": "Close", "volume": "Volume"}
    )
    median_price = float(frame["Close"].median())
    commission = (
        max(0.0, spread_pips) * 0.5 * pip_size / median_price if median_price > 0 else 0.0
    )

    configured = type(
        "ConfiguredForexStrategy",
        (ForexStrategyBase,),
        {
            "cfg": {
                "risk_percent": risk_percent,
                "atr_stop_multiplier": atr_stop_multiplier,
                "atr_take_profit_multiplier": atr_take_profit_multiplier,
                "leverage": leverage,
                "strategy": strategy,
            }
        },
    )

    bt = Backtest(
        frame,
        configured,
        cash=starting_cash_native,
        commission=commission,
        # Match the account leverage so risk-sized unit orders are affordable.
        margin=1.0 / max(leverage, 1.0),
        exclusive_orders=True,
        trade_on_close=False,
    )
    stats = bt.run()
    return PhaseResult(
        stats=stats.to_dict(),
        equity=stats["_equity_curve"].copy(),
        trades=stats["_trades"].copy(),
        starting_cash_native=starting_cash_native,
    )
