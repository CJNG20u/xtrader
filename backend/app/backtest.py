from __future__ import annotations

import asyncio
import math
import time
import uuid
from datetime import datetime, timezone
from typing import Any

import numpy as np
import pandas as pd

from .broker import BrokerBase
from .candles import load_candles
from .config import Settings
from .db import Database
from .instruments import get_spec, quote_per_usd
from .models import (
    BacktestRequest,
    BacktestResult,
    BacktestTrade,
    EquityPoint,
    ParameterSweepRow,
    PerformanceMetrics,
)
from .strategies import enrich_signals, run_backtest_phase


class BacktestRunError(ValueError):
    pass


def _finite(value: Any, default: float = 0.0) -> float:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return default
    if not math.isfinite(number):
        return default
    return number


def _conversion(symbol: str, price: float) -> float:
    spec = get_spec(symbol)
    if spec.quote == "USD":
        return 1.0
    return 1.0 / max(price, 1e-9)


def _phase_metrics(
    phase: Any,
    symbol: str,
    phase_frame: pd.DataFrame,
) -> tuple[PerformanceMetrics, pd.DataFrame, pd.Series]:
    curve = phase.equity.copy()
    curve.index = pd.to_datetime(curve.index, utc=True)
    close = phase_frame["close"].reindex(curve.index).ffill()
    conversions = pd.Series(
        [_conversion(symbol, float(p)) for p in close.to_numpy()], index=curve.index
    )
    equity_native = curve["Equity"].astype(float)
    equity_usd = equity_native * conversions
    peak = equity_usd.cummax()
    drawdown = equity_usd - peak
    drawdown_pct = (equity_usd / peak - 1.0) * 100.0

    starting_usd = float(equity_usd.iloc[0])
    final_usd = float(equity_usd.iloc[-1])
    trades = int(_finite(phase.stats.get("# Trades"), 0))
    metrics = PerformanceMetrics(
        start=curve.index[0].to_pydatetime(),
        end=curve.index[-1].to_pydatetime(),
        bars=len(phase_frame),
        starting_balance=round(starting_usd, 2),
        final_balance=round(final_usd, 2),
        dollar_pnl=round(final_usd - starting_usd, 2),
        total_return_pct=round((final_usd / starting_usd - 1) * 100, 3)
        if starting_usd > 0
        else 0,
        max_drawdown_pct=round(abs(_finite(drawdown_pct.min())), 3),
        dollar_max_drawdown=round(abs(_finite(drawdown.min())), 2),
        win_rate=round(_finite(phase.stats.get("Win Rate [%]")), 2),
        profit_factor=round(_finite(phase.stats.get("Profit Factor")), 3),
        sharpe=round(_finite(phase.stats.get("Sharpe Ratio")), 3),
        sortino=round(_finite(phase.stats.get("Sortino Ratio")), 3),
        trades=trades,
        avg_trade=round((final_usd - starting_usd) / trades, 2) if trades else 0,
        exposure_pct=round(_finite(phase.stats.get("Exposure Time [%]")), 2),
    )
    return metrics, curve, conversions


def _trades_for_phase(
    phase: Any,
    symbol: str,
    phase_name: str,
    conversions: pd.Series,
    start_id: int,
) -> list[BacktestTrade]:
    trades = phase.trades
    if trades is None or len(trades) == 0:
        return []
    out: list[BacktestTrade] = []
    for _, row in trades.iterrows():
        entry_time = pd.Timestamp(row.get("EntryTime"))
        exit_time = pd.Timestamp(row.get("ExitTime"))
        if pd.isna(entry_time) or pd.isna(exit_time):
            continue
        exit_price = float(row.get("ExitPrice", 0) or 0)
        conv = _conversion(symbol, exit_price)
        pnl = _finite(row.get("PnL")) * conv
        size = _finite(row.get("Size"))
        direction = "LONG" if size >= 0 else "SHORT"
        ret = _finite(row.get("ReturnPct")) * 100
        sl = row.get("SL")
        tp = row.get("TP")
        out.append(
            BacktestTrade(
                id=start_id + len(out),
                instrument=symbol,
                direction=direction,  # type: ignore[arg-type]
                units=abs(size),
                entry_time=entry_time.to_pydatetime(),
                exit_time=exit_time.to_pydatetime(),
                entry_price=round(float(row.get("EntryPrice", 0) or 0), 6),
                exit_price=round(exit_price, 6),
                pnl=round(pnl, 2),
                return_pct=round(ret, 3),
                stop_loss=round(float(sl), 6) if sl is not None and not pd.isna(sl) else None,
                take_profit=round(float(tp), 6) if tp is not None and not pd.isna(tp) else None,
                phase=phase_name,  # type: ignore[arg-type]
            )
        )
    return out


def _equity_points(
    curve: pd.DataFrame,
    conversions: pd.Series,
    phase_name: str,
    max_points: int = 1200,
) -> list[EquityPoint]:
    equity_usd = curve["Equity"].astype(float) * conversions
    peak = equity_usd.cummax()
    drawdown_pct = (equity_usd / peak - 1.0) * 100.0
    step = max(1, math.ceil(len(equity_usd) / max_points))
    out: list[EquityPoint] = []
    for idx in range(0, len(equity_usd), step):
        ts = equity_usd.index[idx]
        out.append(
            EquityPoint(
                time=pd.Timestamp(ts).to_pydatetime(),
                equity=round(float(equity_usd.iloc[idx]), 2),
                drawdown_pct=round(float(drawdown_pct.iloc[idx]), 3),
                phase=phase_name,  # type: ignore[arg-type]
            )
        )
    if out and out[-1].time != equity_usd.index[-1].to_pydatetime():
        ts = equity_usd.index[-1]
        out.append(
            EquityPoint(
                time=pd.Timestamp(ts).to_pydatetime(),
                equity=round(float(equity_usd.iloc[-1]), 2),
                drawdown_pct=round(float(drawdown_pct.iloc[-1]), 3),
                phase=phase_name,  # type: ignore[arg-type]
            )
        )
    return out


async def _run_backtest_once(
    broker: BrokerBase,
    db: Database,
    settings: Settings,
    request: BacktestRequest,
) -> BacktestResult:
    started = time.perf_counter()
    spec = get_spec(request.instrument)
    load = await load_candles(
        broker,
        db,
        settings,
        request.instrument,
        request.granularity,
        force=not request.use_cache,
    )
    df = load.df
    if df.empty:
        raise BacktestRunError("No historical candles available for this instrument.")

    if request.start is not None:
        df = df[df.index.date >= request.start]
    if request.end is not None:
        df = df[df.index.date <= request.end]
    df = df[~df.index.duplicated(keep="last")].sort_index()
    if len(df) < 350:
        raise BacktestRunError(
            f"Only {len(df)} bars available after filtering; at least 350 are required "
            "for a meaningful in-sample/out-of-sample split."
        )

    split = int(len(df) * request.split_ratio)
    split = max(220, min(len(df) - 120, split))
    if split >= len(df) - 30:
        raise BacktestRunError("The selected date range is too small for an out-of-sample phase.")

    enriched = enrich_signals(df, request.strategy, request.session)
    in_sample = enriched.iloc[:split].copy()
    out_of_sample = enriched.iloc[split:].copy()

    median_price = float(enriched["close"].median())
    starting_cash_native = request.starting_balance * quote_per_usd(
        request.instrument, median_price
    )
    leverage = 1.0 / spec.margin_rate if spec.margin_rate > 0 else 30.0

    def _run() -> tuple[Any, Any]:
        is_result = run_backtest_phase(
            in_sample,
            strategy=request.strategy,
            risk_percent=request.risk_percent,
            atr_stop_multiplier=request.atr_stop_multiplier,
            atr_take_profit_multiplier=request.atr_take_profit_multiplier,
            leverage=leverage,
            starting_cash_native=starting_cash_native,
            spread_pips=request.spread_pips,
            pip_size=spec.pip_size,
        )
        is_final_native = float(is_result.equity["Equity"].iloc[-1])
        oos_result = run_backtest_phase(
            out_of_sample,
            strategy=request.strategy,
            risk_percent=request.risk_percent,
            atr_stop_multiplier=request.atr_stop_multiplier,
            atr_take_profit_multiplier=request.atr_take_profit_multiplier,
            leverage=leverage,
            starting_cash_native=max(1.0, is_final_native),
            spread_pips=request.spread_pips,
            pip_size=spec.pip_size,
        )
        return is_result, oos_result

    try:
        is_phase, oos_phase = await asyncio.to_thread(_run)
    except Exception as exc:  # backtesting.py raises assorted runtime errors
        raise BacktestRunError(f"Backtest failed: {exc}") from exc

    is_metrics, is_curve, is_conv = _phase_metrics(is_phase, request.instrument, in_sample)
    oos_metrics, oos_curve, oos_conv = _phase_metrics(
        oos_phase, request.instrument, out_of_sample
    )

    trades = _trades_for_phase(is_phase, request.instrument, "in_sample", is_conv, 1)
    trades += _trades_for_phase(
        oos_phase, request.instrument, "out_of_sample", oos_conv, len(trades) + 1
    )

    equity_curve = _equity_points(is_curve, is_conv, "in_sample")
    equity_curve += _equity_points(oos_curve, oos_conv, "out_of_sample")

    return BacktestResult(
        id=uuid.uuid4().hex,
        request=request,
        in_sample=is_metrics,
        out_of_sample=oos_metrics,
        equity_curve=equity_curve,
        trades=trades,
        data_source=load.source,
        bars=len(df),
        cached=load.cached,
        duration_ms=int((time.perf_counter() - started) * 1000),
        created_at=datetime.now(timezone.utc),
    )


def _sweep_candidates(base: float, deltas: tuple[float, ...], low: float, high: float) -> list[float]:
    values = {
        round(min(high, max(low, base + delta)), 1)
        for delta in deltas
    }
    return sorted(values)


async def _run_parameter_sweep(
    broker: BrokerBase,
    db: Database,
    settings: Settings,
    request: BacktestRequest,
    baseline: BacktestResult,
) -> list[ParameterSweepRow]:
    sl_values = _sweep_candidates(request.atr_stop_multiplier, (-0.4, 0.0, 0.4), 0.5, 4.0)
    tp_values = _sweep_candidates(
        request.atr_take_profit_multiplier, (-0.6, 0.0, 0.6), 1.0, 6.0
    )
    base_sl = round(request.atr_stop_multiplier, 1)
    base_tp = round(request.atr_take_profit_multiplier, 1)
    rows: list[ParameterSweepRow] = []
    row_number = 1
    for stop in sl_values:
        for target in tp_values:
            is_baseline = stop == base_sl and target == base_tp
            if is_baseline:
                result = baseline
            else:
                variant = request.model_copy(
                    update={
                        "atr_stop_multiplier": stop,
                        "atr_take_profit_multiplier": target,
                        "include_sweep": False,
                    }
                )
                result = await _run_backtest_once(broker, db, settings, variant)

            is_metrics = result.in_sample
            oos_metrics = result.out_of_sample
            net_profit = is_metrics.dollar_pnl + oos_metrics.dollar_pnl
            starting = result.request.starting_balance or request.starting_balance
            rows.append(
                ParameterSweepRow(
                    id=f"SWP-{row_number}",
                    sl_atr=stop,
                    tp_atr=target,
                    risk_percent=result.request.risk_percent,
                    net_return_percent=round(net_profit / starting * 100, 2)
                    if starting > 0
                    else 0.0,
                    net_profit_usd=round(net_profit, 2),
                    sharpe_ratio=round(is_metrics.sharpe, 2),
                    oos_sharpe_ratio=round(oos_metrics.sharpe, 2),
                    profit_factor=round(
                        oos_metrics.profit_factor
                        if oos_metrics.trades
                        else is_metrics.profit_factor,
                        2,
                    ),
                    max_drawdown_percent=round(
                        max(is_metrics.max_drawdown_pct, oos_metrics.max_drawdown_pct), 2
                    ),
                    max_drawdown_usd=round(
                        max(
                            is_metrics.dollar_max_drawdown,
                            oos_metrics.dollar_max_drawdown,
                        ),
                        2,
                    ),
                    total_trades=is_metrics.trades + oos_metrics.trades,
                )
            )
            row_number += 1
    rows.sort(key=lambda row: row.sharpe_ratio, reverse=True)
    return rows


async def run_backtest(
    broker: BrokerBase,
    db: Database,
    settings: Settings,
    request: BacktestRequest,
) -> BacktestResult:
    result = await _run_backtest_once(broker, db, settings, request)
    if request.include_sweep:
        result.parameter_sweep = await _run_parameter_sweep(
            broker, db, settings, request, result
        )
    return result
