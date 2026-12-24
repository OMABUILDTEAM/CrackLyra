"""Daily video-room adapter.

Only two operations are needed: create an ephemeral room with recording forced
off, and mint a short-lived meeting token for one participant. Without an API key
the caller can build a clearly labelled stub room instead.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.core.config import Settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class DailyError(RuntimeError):
    pass


class DailyClient:
    def __init__(self, settings: Settings) -> None:
        self._api_key = settings.daily_api_key
        self._base_url = settings.daily_base_url.rstrip("/")
        if not self._api_key:
            raise DailyError("Daily API key is not configured")

    async def create_room(self, *, name: str, expires_at: int) -> dict[str, str]:
        payload: dict[str, Any] = {
            "name": name,
            "properties": {
                "enable_recording": False,
                "exp": expires_at,
                "eject_at_room_exp": True,
            },
        }
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.post(
                f"{self._base_url}/rooms",
                json=payload,
                headers={"Authorization": f"Bearer {self._api_key}"},
            )
        if response.status_code >= 300:
            logger.warning("daily_room_failed", status=response.status_code)
            raise DailyError("Could not create Daily room")
        body = response.json()
        url = body.get("url")
        room_name = body.get("name") or name
        if not isinstance(url, str) or not isinstance(room_name, str):
            raise DailyError("Daily response missing room url")
        return {"room_name": room_name, "room_url": url}

    async def create_meeting_token(
        self,
        *,
        room_name: str,
        user_name: str,
        is_owner: bool,
        expires_at: int,
    ) -> str:
        payload: dict[str, Any] = {
            "properties": {
                "room_name": room_name,
                "user_name": user_name,
                "is_owner": is_owner,
                "exp": expires_at,
            }
        }
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.post(
                f"{self._base_url}/meeting-tokens",
                json=payload,
                headers={"Authorization": f"Bearer {self._api_key}"},
            )
        if response.status_code >= 300:
            logger.warning("daily_token_failed", status=response.status_code)
            raise DailyError("Could not create Daily meeting token")
        body = response.json()
        token = body.get("token")
        if not isinstance(token, str):
            raise DailyError("Daily response missing meeting token")
        return token
