"""College, cohort, invite, and seat contracts."""

from __future__ import annotations

from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.core.timezones import iso_utc


class CollegeCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    domain: str | None = Field(default=None, max_length=255)


class CollegeResponse(BaseModel):
    id: str
    name: str
    domain: str | None
    created_at: str


class CollegeListResponse(BaseModel):
    items: list[CollegeResponse]
    count: int


class CohortCreate(BaseModel):
    college_id: UUID
    name: str = Field(min_length=1, max_length=200)


class CollegeCohortCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class CohortResponse(BaseModel):
    id: str
    college_id: str
    college_name: str
    name: str
    created_at: str


class CohortListResponse(BaseModel):
    items: list[CohortResponse]
    count: int


class InviteBatchCreate(BaseModel):
    count: int = Field(default=1, ge=1, le=200)


class InviteCodeItem(BaseModel):
    seat_id: str
    cohort_id: str
    status: str
    invite_code: str


class InviteBatchResponse(BaseModel):
    items: list[InviteCodeItem]
    count: int
    note: str = "Invite codes are shown once and stored only as a hash."


class SeatResponse(BaseModel):
    id: str
    cohort_id: str
    status: str
    claimed_by_student_id: str | None = None
    claimed_at: str | None = None
    used_at: str | None = None
    created_at: str


class SeatListResponse(BaseModel):
    items: list[SeatResponse]
    count: int


class InviteRedeemRequest(BaseModel):
    code: str = Field(min_length=1, max_length=256)


class CohortProgressResponse(BaseModel):
    total_seats: int
    available: int
    claimed: int
    used: int
    revoked: int
    students: int
    bookings_confirmed: int
    bookings_completed: int


def college_view(college: Any) -> CollegeResponse:
    return CollegeResponse(
        id=str(college.id),
        name=college.name,
        domain=college.domain,
        created_at=iso_utc(college.created_at),
    )


def cohort_view(cohort: Any, college_name: str) -> CohortResponse:
    return CohortResponse(
        id=str(cohort.id),
        college_id=str(cohort.college_id),
        college_name=college_name,
        name=cohort.name,
        created_at=iso_utc(cohort.created_at),
    )


def seat_view(seat: Any) -> SeatResponse:
    return SeatResponse(
        id=str(seat.id),
        cohort_id=str(seat.cohort_id),
        status=seat.status,
        claimed_by_student_id=(
            str(seat.claimed_by_student_id) if seat.claimed_by_student_id else None
        ),
        claimed_at=iso_utc(seat.claimed_at) if seat.claimed_at else None,
        used_at=iso_utc(seat.used_at) if seat.used_at else None,
        created_at=iso_utc(seat.created_at),
    )
