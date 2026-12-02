from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Callable

from .models import NewsEvent


def _nth_weekday(
    year: int, month: int, weekday: int, nth: int, hour: int, minute: int
) -> datetime:
    first = datetime(year, month, 1, hour, minute, tzinfo=timezone.utc)
    offset = (weekday - first.weekday()) % 7
    return first + timedelta(days=offset + (nth - 1) * 7)


def _next_month(year: int, month: int) -> tuple[int, int]:
    return (year + 1, 1) if month == 12 else (year, month + 1)


def _next_occurrence(
    now: datetime,
    nth: int,
    weekday: int,
    hour: int,
    minute: int,
) -> datetime:
    candidate = _nth_weekday(now.year, now.month, weekday, nth, hour, minute)
    if candidate <= now:
        year, month = _next_month(now.year, now.month)
        candidate = _nth_weekday(year, month, weekday, nth, hour, minute)
    return candidate


def _countdown(target: datetime, now: datetime) -> str:
    delta = target - now
    total_minutes = max(0, int(delta.total_seconds() // 60))
    days, remainder = divmod(total_minutes, 24 * 60)
    hours, minutes = divmod(remainder, 60)
    if days:
        return f"In {days}d {hours:02d}h"
    if hours:
        return f"In {hours}h {minutes:02d}m"
    return f"In {minutes}m"


_EVENT_TEMPLATES: list[tuple[str, str, Callable[[datetime], datetime]]] = [
    (
        "US Non-Farm Payrolls (NFP)",
        "USD",
        lambda now: _next_occurrence(now, 1, 4, 13, 30),  # first Friday
    ),
    (
        "FOMC Interest Rate Decision & Press Conf.",
        "USD",
        lambda now: _next_occurrence(now, 3, 2, 19, 0),  # third Wednesday
    ),
    (
        "ECB Monetary Policy Statement",
        "EUR",
        lambda now: _next_occurrence(now, 2, 3, 13, 15),  # second Thursday
    ),
    (
        "BoE Bank Rate & MPC Vote",
        "GBP",
        lambda now: _next_occurrence(now, 2, 3, 12, 0),  # second Thursday
    ),
]


def upcoming_news(now: datetime | None = None) -> list[NewsEvent]:
    current = now or datetime.now(timezone.utc)
    events: list[NewsEvent] = []
    for index, (title, currency, resolver) in enumerate(_EVENT_TEMPLATES, start=1):
        scheduled = resolver(current)
        events.append(
            NewsEvent(
                id=f"EVT-{index}",
                title=title,
                currency=currency,
                impact="HIGH",
                scheduled_utc=scheduled,
                countdown=_countdown(scheduled, current),
            )
        )
    return sorted(events, key=lambda item: item.scheduled_utc)
