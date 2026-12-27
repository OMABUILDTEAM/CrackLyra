"""Timezone helpers.

Every timestamp is stored in UTC. India has no DST, so the presentation offset is
a constant — which is why a fixed offset is honest here and a tz database lookup
would be noise.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30), "IST")


def to_ist(value: datetime) -> datetime:
    """Return the same instant in IST, whether the input was naive or aware.

    A naive value is treated as UTC: everything written by this API is aware, and
    guessing a local zone from a bare datetime is how off-by-5:30 bugs start.
    """
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(IST)


def as_utc(value: datetime) -> datetime:
    """Normalise an incoming datetime to aware UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def iso_utc(value: datetime) -> str:
    return as_utc(value).isoformat()


def iso_ist(value: datetime) -> str:
    return to_ist(value).isoformat()


def now_utc() -> datetime:
    return datetime.now(UTC)
