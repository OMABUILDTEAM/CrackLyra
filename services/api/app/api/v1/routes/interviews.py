from __future__ import annotations

import hmac
import json
import uuid
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Request

from app.api.deps import SessionDep, get_current_user
from app.core.errors import AppError
from app.core.security import CurrentUser
from app.core.timezones import iso_ist, iso_utc
from app.schemas.interview import (
    ConsentCreate,
    ConsentResponse,
    ContextCreate,
    DailyWebhookResponse,
    InterviewOverviewResponse,
    JoinResponse,
    TechnicalEventCreate,
    TechnicalEventResponse,
    event_view,
    room_view,
)
from app.services import interviews as interview_service

router = APIRouter(prefix="/interviews", tags=["interviews"])

AnyUser = Annotated[CurrentUser, Depends(get_current_user)]


@router.post("/webhooks/daily", response_model=DailyWebhookResponse)
async def daily_webhook(request: Request, session: SessionDep) -> DailyWebhookResponse:
    settings = request.app.state.settings
    if not settings.daily_webhook_secret:
        raise AppError("webhook_invalid", "Webhook secret is not configured.", 503)
    authorization = request.headers.get("Authorization", "")
    expected = f"Bearer {settings.daily_webhook_secret}"
    if not authorization or not hmac.compare_digest(authorization, expected):
        raise AppError("webhook_invalid", "Webhook secret verification failed.", 400)

    raw = await request.body()
    try:
        body: Any = json.loads(raw or b"{}")
    except json.JSONDecodeError as exc:
        raise AppError("webhook_invalid", "Webhook body is not valid JSON.", 400) from exc
    if not isinstance(body, dict):
        raise AppError("webhook_invalid", "Webhook body must be an object.", 400)

    result = await interview_service.handle_daily_webhook(session, body)
    return DailyWebhookResponse(
        status=str(result["status"]),
        event_id=result.get("event_id"),
        booking_id=result.get("booking_id"),
    )


@router.get("/{booking_id}", response_model=InterviewOverviewResponse)
async def get_interview(
    session: SessionDep, user: AnyUser, booking_id: uuid.UUID
) -> InterviewOverviewResponse:
    data = await interview_service.get_interview(session, booking_id=booking_id, user=user)
    booking = data["booking"]
    slot = data["slot"]
    room = data["room"]
    return InterviewOverviewResponse(
        booking_id=str(booking.id),
        status=booking.status,
        student_id=str(booking.student_id),
        interviewer_id=str(slot.interviewer_id),
        start_at_utc=iso_utc(booking.start_at_utc),
        end_at_utc=iso_utc(booking.end_at_utc),
        start_at_ist=iso_ist(booking.start_at_utc),
        end_at_ist=iso_ist(booking.end_at_utc),
        consent_accepted=bool(data["consent_accepted"]),
        room=room_view(room) if room is not None else None,
    )


@router.post("/{booking_id}/consent", status_code=201, response_model=ConsentResponse)
async def record_consent(
    session: SessionDep,
    user: AnyUser,
    booking_id: uuid.UUID,
    payload: ConsentCreate,
) -> ConsentResponse:
    record = await interview_service.record_consent(
        session,
        booking_id=booking_id,
        user=user,
        kind=payload.kind,
        version=payload.version,
    )
    return ConsentResponse(
        id=str(record.id),
        booking_id=str(record.booking_id),
        user_id=str(record.user_id),
        kind=record.kind,
        version=record.version,
        accepted_at=iso_utc(record.accepted_at),
    )


@router.post("/{booking_id}/join", response_model=JoinResponse)
async def join_room(
    request: Request, session: SessionDep, user: AnyUser, booking_id: uuid.UUID
) -> JoinResponse:
    data = await interview_service.join_room(
        session,
        settings=request.app.state.settings,
        booking_id=booking_id,
        user=user,
    )
    booking = data["booking"]
    room = data["room"]
    return JoinResponse(
        booking_id=str(booking.id),
        room_name=room.room_name,
        room_url=room.room_url,
        token=data["token"],
        provider=data["provider"],
        is_owner=bool(data["is_owner"]),
        recording_enabled=bool(room.recording_enabled),
        expires_at_utc=iso_utc(room.expires_at),
        expires_at_ist=iso_ist(room.expires_at),
    )


@router.post("/{booking_id}/events", status_code=201, response_model=TechnicalEventResponse)
async def record_event(
    session: SessionDep,
    user: AnyUser,
    booking_id: uuid.UUID,
    payload: TechnicalEventCreate,
) -> TechnicalEventResponse:
    event = await interview_service.record_event(
        session,
        booking_id=booking_id,
        user=user,
        event_type=payload.type,
        occurred_at=payload.occurred_at,
        metadata=payload.metadata,
    )
    return event_view(event)


@router.post("/{booking_id}/context", response_model=TechnicalEventResponse)
async def submit_context(
    session: SessionDep,
    user: AnyUser,
    booking_id: uuid.UUID,
    payload: ContextCreate,
) -> TechnicalEventResponse:
    event = await interview_service.submit_context(
        session,
        booking_id=booking_id,
        user=user,
        event_id=payload.event_id,
        context_note=payload.context_note,
    )
    return event_view(event)
