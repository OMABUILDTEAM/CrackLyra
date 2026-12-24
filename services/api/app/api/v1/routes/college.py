from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import SessionDep, require_roles
from app.core.errors import forbidden
from app.core.security import CurrentUser
from app.schemas.college import (
    CohortListResponse,
    CohortProgressResponse,
    CohortResponse,
    CollegeCohortCreate,
    InviteBatchCreate,
    InviteBatchResponse,
    InviteCodeItem,
    InviteRedeemRequest,
    SeatListResponse,
    SeatResponse,
    cohort_view,
    seat_view,
)
from app.services import colleges as college_service

router = APIRouter(tags=["college"])

CollegeUser = Annotated[CurrentUser, Depends(require_roles("college"))]
StudentUser = Annotated[CurrentUser, Depends(require_roles("student"))]


@router.get("/college/cohorts", response_model=CohortListResponse)
async def list_my_college_cohorts(session: SessionDep, user: CollegeUser) -> CohortListResponse:
    rows = await college_service.list_cohorts(session, college_id=user.college_id)
    items = [cohort_view(cohort, college_name) for cohort, college_name in rows]
    return CohortListResponse(items=items, count=len(items))


@router.post("/college/cohorts", status_code=201, response_model=CohortResponse)
async def create_my_college_cohort(
    session: SessionDep, user: CollegeUser, payload: CollegeCohortCreate
) -> CohortResponse:
    if user.college_id is None:
        raise forbidden("Your account is not linked to a college.")
    cohort = await college_service.create_cohort(
        session, college_id=user.college_id, name=payload.name
    )
    created, college_name = await college_service.get_cohort(session, cohort.id)
    return cohort_view(created, college_name)


@router.post(
    "/college/cohorts/{cohort_id}/invites", status_code=201, response_model=InviteBatchResponse
)
async def create_invites(
    session: SessionDep, user: CollegeUser, cohort_id: uuid.UUID, payload: InviteBatchCreate
) -> InviteBatchResponse:
    cohort, _ = await college_service.get_cohort(session, cohort_id)
    college_service.ensure_college_owns(cohort, user.college_id)
    created = await college_service.create_invites(
        session, cohort_id=cohort.id, count=payload.count
    )
    items = [
        InviteCodeItem(
            seat_id=str(seat.id),
            cohort_id=str(seat.cohort_id),
            status=seat.status,
            invite_code=code,
        )
        for seat, code in created
    ]
    return InviteBatchResponse(items=items, count=len(items))


@router.get("/college/cohorts/{cohort_id}/seats", response_model=SeatListResponse)
async def list_cohort_seats(
    session: SessionDep, user: CollegeUser, cohort_id: uuid.UUID
) -> SeatListResponse:
    cohort, _ = await college_service.get_cohort(session, cohort_id)
    college_service.ensure_college_owns(cohort, user.college_id)
    seats = await college_service.list_seats(session, cohort_id=cohort.id)
    items = [seat_view(seat) for seat in seats]
    return SeatListResponse(items=items, count=len(items))


@router.get("/college/cohorts/{cohort_id}/progress", response_model=CohortProgressResponse)
async def cohort_progress(
    session: SessionDep, user: CollegeUser, cohort_id: uuid.UUID
) -> CohortProgressResponse:
    cohort, _ = await college_service.get_cohort(session, cohort_id)
    college_service.ensure_college_owns(cohort, user.college_id)
    progress = await college_service.cohort_progress(session, cohort_id=cohort.id)
    return CohortProgressResponse(**progress)


@router.post("/invites/redeem", response_model=SeatResponse)
async def redeem_invite(
    session: SessionDep, user: StudentUser, payload: InviteRedeemRequest
) -> SeatResponse:
    seat = await college_service.redeem_invite(session, student_id=user.id, code=payload.code)
    return seat_view(seat)
