"""Interview room access, consent, technical events, and Daily webhooks."""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.errors import AppError, forbidden, not_found
from app.core.logging import get_logger
from app.core.security import CurrentUser
from app.core.timezones import as_utc, iso_ist, iso_utc, now_utc
from app.db.models import (
    AttendanceEvent,
    AuditLog,
    Booking,
    ConsentRecord,
    InterviewRoom,
    Profile,
    Slot,
    TechnicalEvent,
)
from app.services.daily import DailyClient, DailyError

logger = get_logger(__name__)

TECHNICAL_EVENT_TYPES = {
    "connection_lost",
    "mic_muted",
    "tab_hidden",
    "device_error",
    "reconnected",
}
ISSUE_RESOLUTIONS = {"reviewed", "restored", "dismissed"}


async def _booking_and_slot(session: AsyncSession, booking_id: uuid.UUID) -> tuple[Booking, Slot]:
    row = (
        await session.execute(
            select(Booking, Slot)
            .join(Slot, Booking.slot_id == Slot.id)
            .where(Booking.id == booking_id)
        )
    ).first()
    if row is None:
        raise not_found("Booking not found")
    return row[0], row[1]


def _authorize_participant(user: CurrentUser, booking: Booking, slot: Slot) -> None:
    is_assigned = user.id == booking.student_id or user.id == slot.interviewer_id
    if not is_assigned:
        raise forbidden("You are not assigned to this interview.")


async def _participant_booking(
    session: AsyncSession, booking_id: uuid.UUID, user: CurrentUser
) -> tuple[Booking, Slot]:
    booking, slot = await _booking_and_slot(session, booking_id)
    _authorize_participant(user, booking, slot)
    return booking, slot


async def record_consent(
    session: AsyncSession,
    *,
    booking_id: uuid.UUID,
    user: CurrentUser,
    kind: str,
    version: str,
) -> ConsentRecord:
    booking, slot = await _participant_booking(session, booking_id, user)
    if booking.status != "confirmed":
        raise AppError(
            "booking_not_confirmed",
            "This interview is not confirmed.",
            409,
            details={"status": booking.status},
        )
    if kind != "no_recording":
        raise AppError("validation_error", "Unsupported consent kind.", 422)

    await session.execute(
        pg_insert(ConsentRecord)
        .values(
            id=uuid.uuid4(),
            booking_id=booking.id,
            user_id=user.id,
            kind=kind,
            version=version,
        )
        .on_conflict_do_nothing(index_elements=["booking_id", "user_id", "kind", "version"])
    )
    record = (
        await session.execute(
            select(ConsentRecord).where(
                ConsentRecord.booking_id == booking.id,
                ConsentRecord.user_id == user.id,
                ConsentRecord.kind == kind,
                ConsentRecord.version == version,
            )
        )
    ).scalar_one()
    await session.commit()
    return record


async def _has_consent(session: AsyncSession, booking_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    record_id = (
        await session.execute(
            select(ConsentRecord.id)
            .where(
                ConsentRecord.booking_id == booking_id,
                ConsentRecord.user_id == user_id,
                ConsentRecord.kind == "no_recording",
            )
            .limit(1)
        )
    ).scalar_one_or_none()
    return record_id is not None


async def get_interview(
    session: AsyncSession, *, booking_id: uuid.UUID, user: CurrentUser
) -> dict[str, Any]:
    booking, slot = await _booking_and_slot(session, booking_id)
    if user.role != "admin":
        _authorize_participant(user, booking, slot)
    room = (
        await session.execute(select(InterviewRoom).where(InterviewRoom.booking_id == booking.id))
    ).scalar_one_or_none()
    return {
        "booking": booking,
        "slot": slot,
        "room": room,
        "consent_accepted": await _has_consent(session, booking.id, user.id),
    }


def _room_expiry(booking: Booking, settings: Settings) -> datetime:
    expires = booking.end_at_utc + timedelta(minutes=settings.daily_room_grace_minutes)
    floor = now_utc() + timedelta(minutes=15)
    return expires if expires > floor else floor


async def join_room(
    session: AsyncSession,
    *,
    settings: Settings,
    booking_id: uuid.UUID,
    user: CurrentUser,
) -> dict[str, Any]:
    booking, slot = await _participant_booking(session, booking_id, user)
    if booking.status != "confirmed":
        raise AppError(
            "booking_not_confirmed",
            "This interview is not confirmed.",
            409,
            details={"status": booking.status},
        )

    now = now_utc()
    opens_at = booking.start_at_utc - timedelta(minutes=settings.interview_join_early_minutes)
    closes_at = booking.end_at_utc
    if now < opens_at:
        raise AppError(
            "room_not_open",
            "This interview room is not open yet.",
            409,
            details={"opens_at_utc": iso_utc(opens_at), "opens_at_ist": iso_ist(opens_at)},
        )
    if now >= closes_at:
        raise AppError("room_closed", "This interview has already ended.", 409)

    if not await _has_consent(session, booking.id, user.id):
        raise AppError(
            "consent_required",
            "Accept the no-recording consent before joining.",
            409,
        )

    provider = "daily" if settings.daily_enabled else "stub"
    room = (
        await session.execute(
            select(InterviewRoom).where(InterviewRoom.booking_id == booking.id).with_for_update()
        )
    ).scalar_one_or_none()

    if room is None or room.provider != provider or room.expires_at <= now + timedelta(minutes=1):
        expires = _room_expiry(booking, settings)
        room_name = f"cracklyra-{booking.id.hex[:12]}-{uuid.uuid4().hex[:8]}"
        if settings.daily_enabled:
            client = DailyClient(settings)
            try:
                created = await client.create_room(
                    name=room_name, expires_at=int(expires.timestamp())
                )
            except DailyError as exc:
                raise AppError(
                    "room_unavailable", "Could not open the interview room.", 502
                ) from exc
            room_name = created["room_name"]
            room_url = created["room_url"]
            provider = "daily"
        else:
            room_url = f"https://stub.daily.local/{room_name}"

        if room is None:
            room = InterviewRoom(
                id=uuid.uuid4(),
                booking_id=booking.id,
                provider=provider,
                room_name=room_name,
                room_url=room_url,
                expires_at=expires,
                recording_enabled=False,
            )
            session.add(room)
        else:
            room.provider = provider
            room.room_name = room_name
            room.room_url = room_url
            room.expires_at = expires
            room.recording_enabled = False

    token_expiry = int(room.expires_at.timestamp())
    display_name = user.full_name or user.email
    is_owner = user.id == slot.interviewer_id
    if settings.daily_enabled:
        client = DailyClient(settings)
        try:
            token = await client.create_meeting_token(
                room_name=room.room_name,
                user_name=display_name,
                is_owner=is_owner,
                expires_at=token_expiry,
            )
        except DailyError as exc:
            raise AppError("room_unavailable", "Could not open the interview room.", 502) from exc
    else:
        token = f"stub_token_{room.id.hex}_{user.id.hex[:8]}_{uuid.uuid4().hex[:8]}"

    await session.commit()
    logger.info(
        "interview_joined",
        booking_id=str(booking.id),
        room_id=str(room.id),
        provider=room.provider,
        user_id=str(user.id),
    )
    return {
        "booking": booking,
        "slot": slot,
        "room": room,
        "token": token,
        "provider": room.provider,
        "is_owner": is_owner,
    }


async def record_event(
    session: AsyncSession,
    *,
    booking_id: uuid.UUID,
    user: CurrentUser,
    event_type: str,
    occurred_at: datetime | None,
    metadata: dict[str, Any],
) -> TechnicalEvent:
    booking, _ = await _participant_booking(session, booking_id, user)
    if event_type not in TECHNICAL_EVENT_TYPES:
        raise AppError(
            "validation_error",
            "Unknown technical event type.",
            422,
            details={"allowed": sorted(TECHNICAL_EVENT_TYPES)},
        )
    if occurred_at is not None and occurred_at.tzinfo is None:
        raise AppError(
            "validation_error",
            "occurred_at must include a timezone offset (ISO-8601).",
            422,
        )
    event = TechnicalEvent(
        id=uuid.uuid4(),
        booking_id=booking.id,
        user_id=user.id,
        type=event_type,
        occurred_at=as_utc(occurred_at) if occurred_at is not None else now_utc(),
        metadata_json=metadata,
        resolution_status="open",
    )
    session.add(event)
    await session.commit()
    return event


async def submit_context(
    session: AsyncSession,
    *,
    booking_id: uuid.UUID,
    user: CurrentUser,
    event_id: uuid.UUID | None,
    context_note: str,
) -> TechnicalEvent:
    booking, _ = await _participant_booking(session, booking_id, user)
    if event_id is not None:
        event = (
            await session.execute(
                select(TechnicalEvent)
                .where(TechnicalEvent.id == event_id, TechnicalEvent.booking_id == booking.id)
                .with_for_update()
            )
        ).scalar_one_or_none()
    else:
        event = (
            await session.execute(
                select(TechnicalEvent)
                .where(
                    TechnicalEvent.booking_id == booking.id,
                    TechnicalEvent.user_id == user.id,
                )
                .order_by(TechnicalEvent.occurred_at.desc(), TechnicalEvent.created_at.desc())
                .limit(1)
                .with_for_update()
            )
        ).scalar_one_or_none()
    if event is None:
        raise not_found("Technical event not found")
    event.context_note = context_note
    await session.commit()
    return event


async def list_issues(
    session: AsyncSession, *, status: str | None = None, limit: int = 100
) -> list[tuple[TechnicalEvent, uuid.UUID, str | None]]:
    statement = (
        select(TechnicalEvent, Booking.student_id, Profile.full_name)
        .join(Booking, TechnicalEvent.booking_id == Booking.id)
        .join(Profile, Booking.student_id == Profile.id)
        .order_by(TechnicalEvent.occurred_at.desc())
        .limit(limit)
    )
    if status is not None:
        statement = statement.where(TechnicalEvent.resolution_status == status)
    rows = (await session.execute(statement)).all()
    return [(row[0], row[1], row[2]) for row in rows]


async def resolve_issue(
    session: AsyncSession,
    *,
    issue_id: uuid.UUID,
    admin_id: uuid.UUID,
    resolution_status: str,
) -> TechnicalEvent:
    if resolution_status not in ISSUE_RESOLUTIONS:
        raise AppError("validation_error", "Unsupported resolution status.", 422)
    event = (
        await session.execute(
            select(TechnicalEvent).where(TechnicalEvent.id == issue_id).with_for_update()
        )
    ).scalar_one_or_none()
    if event is None:
        raise not_found("Issue not found")
    if event.resolution_status == resolution_status:
        return event
    previous = event.resolution_status
    event.resolution_status = resolution_status
    event.resolved_by = admin_id
    event.resolved_at = now_utc()
    session.add(
        AuditLog(
            actor_id=admin_id,
            action="issue_resolved",
            entity="technical_event",
            entity_id=event.id,
            before={"resolution_status": previous},
            after={"resolution_status": resolution_status},
        )
    )
    await session.commit()
    return event


def _parse_uuid(value: object) -> uuid.UUID | None:
    if not isinstance(value, str):
        return None
    try:
        return uuid.UUID(value)
    except ValueError:
        return None


def _parse_datetime(value: object) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=UTC)
    return parsed.astimezone(UTC)


async def handle_daily_webhook(
    session: AsyncSession, body: dict[str, Any]
) -> dict[str, str | None]:
    payload = body.get("payload") if isinstance(body.get("payload"), dict) else {}
    assert isinstance(payload, dict)
    event_type = str(body.get("event") or body.get("type") or "unknown")
    event_id_value = body.get("id") or body.get("event_id")
    if isinstance(event_id_value, str) and event_id_value:
        event_id = event_id_value
    else:
        canonical = json.dumps(body, sort_keys=True, default=str).encode("utf-8")
        event_id = f"sha256_{hashlib.sha256(canonical).hexdigest()}"

    room_name_value = payload.get("room_name") or body.get("room_name")
    room_name = room_name_value if isinstance(room_name_value, str) else None
    booking_id: uuid.UUID | None = None
    if room_name:
        room = (
            await session.execute(select(InterviewRoom).where(InterviewRoom.room_name == room_name))
        ).scalar_one_or_none()
        if room is not None:
            booking_id = room.booking_id

    user_id = _parse_uuid(payload.get("user_id") or body.get("user_id"))
    occurred_at = _parse_datetime(body.get("timestamp") or body.get("occurred_at"))

    claimed = (
        await session.execute(
            pg_insert(AttendanceEvent)
            .values(
                id=uuid.uuid4(),
                provider="daily",
                provider_event_id=event_id,
                event_type=event_type,
                booking_id=booking_id,
                user_id=user_id,
                room_name=room_name,
                occurred_at=occurred_at,
                payload_json=body,
            )
            .on_conflict_do_nothing(index_elements=["provider_event_id"])
            .returning(AttendanceEvent.id)
        )
    ).scalar_one_or_none()
    if claimed is None:
        await session.rollback()
        return {"status": "duplicate", "event_id": event_id, "booking_id": None}

    if event_type == "meeting.ended" and booking_id is not None:
        booking = await session.get(Booking, booking_id)
        if booking is not None and booking.status == "confirmed":
            booking.status = "completed"

    await session.commit()
    logger.info(
        "daily_webhook_processed",
        event_type=event_type,
        booking_id=str(booking_id) if booking_id else None,
    )
    return {
        "status": "processed",
        "event_id": event_id,
        "booking_id": str(booking_id) if booking_id else None,
    }
