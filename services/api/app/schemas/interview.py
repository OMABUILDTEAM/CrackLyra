"""Interview room, consent, and technical event contracts."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.core.timezones import iso_ist, iso_utc

DEFAULT_CONSENT_VERSION = "release-1"


class ConsentCreate(BaseModel):
    kind: Literal["no_recording"] = "no_recording"
    version: str = Field(default=DEFAULT_CONSENT_VERSION, min_length=1, max_length=64)


class ConsentResponse(BaseModel):
    id: str
    booking_id: str
    user_id: str
    kind: str
    version: str
    accepted_at: str


class InterviewRoomResponse(BaseModel):
    provider: str
    room_name: str
    room_url: str
    expires_at_utc: str
    expires_at_ist: str
    recording_enabled: bool = False


class InterviewOverviewResponse(BaseModel):
    booking_id: str
    status: str
    student_id: str
    interviewer_id: str
    start_at_utc: str
    end_at_utc: str
    start_at_ist: str
    end_at_ist: str
    consent_accepted: bool
    consent_version: str = DEFAULT_CONSENT_VERSION
    room: InterviewRoomResponse | None = None


class JoinResponse(BaseModel):
    booking_id: str
    room_name: str
    room_url: str
    token: str
    provider: str
    is_owner: bool
    recording_enabled: bool = False
    expires_at_utc: str
    expires_at_ist: str


class TechnicalEventCreate(BaseModel):
    type: str = Field(min_length=1, max_length=64)
    occurred_at: datetime | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class TechnicalEventResponse(BaseModel):
    id: str
    booking_id: str
    user_id: str | None = None
    type: str
    occurred_at_utc: str
    occurred_at_ist: str
    metadata: dict[str, Any] = Field(default_factory=dict)
    context_note: str | None = None
    resolution_status: str
    resolved_by: str | None = None
    resolved_at: str | None = None
    created_at: str


class ContextCreate(BaseModel):
    event_id: UUID | None = None
    context_note: str = Field(min_length=1, max_length=2000)


class IssueResponse(TechnicalEventResponse):
    student_id: str
    student_name: str | None = None


class IssueListResponse(BaseModel):
    items: list[IssueResponse]
    count: int


class IssueResolveRequest(BaseModel):
    resolution_status: Literal["reviewed", "restored", "dismissed"]


class DailyWebhookResponse(BaseModel):
    status: str
    event_id: str | None = None
    booking_id: str | None = None


def room_view(room: Any) -> InterviewRoomResponse:
    return InterviewRoomResponse(
        provider=room.provider,
        room_name=room.room_name,
        room_url=room.room_url,
        expires_at_utc=iso_utc(room.expires_at),
        expires_at_ist=iso_ist(room.expires_at),
        recording_enabled=bool(room.recording_enabled),
    )


def event_view(event: Any) -> TechnicalEventResponse:
    return TechnicalEventResponse(
        id=str(event.id),
        booking_id=str(event.booking_id),
        user_id=str(event.user_id) if event.user_id else None,
        type=event.type,
        occurred_at_utc=iso_utc(event.occurred_at),
        occurred_at_ist=iso_ist(event.occurred_at),
        metadata=event.metadata_json or {},
        context_note=event.context_note,
        resolution_status=event.resolution_status,
        resolved_by=str(event.resolved_by) if event.resolved_by else None,
        resolved_at=iso_utc(event.resolved_at) if event.resolved_at else None,
        created_at=iso_utc(event.created_at),
    )
