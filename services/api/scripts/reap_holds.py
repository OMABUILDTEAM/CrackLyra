"""Release lapsed booking holds.

Schedule this every minute (Render cron, systemd timer, Task Scheduler):

    uv run python scripts/reap_holds.py

The API also expires a stale hold lazily when the same slot is booked again, so a
missed cron tick delays availability but never blocks a real student forever.
"""

from __future__ import annotations

import asyncio
import sys

from app.core.config import get_settings
from app.db.session import configure_database, dispose_database, get_session_factory
from app.services.booking import expire_holds


async def main() -> int:
    settings = get_settings()
    if not settings.database_url:
        print("DATABASE_URL is required", file=sys.stderr)
        return 1

    configure_database(settings.database_url)
    try:
        async with get_session_factory()() as session:
            released = await expire_holds(session)
    finally:
        await dispose_database()

    print(f"released {released} hold(s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
