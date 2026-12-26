from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import SessionDep, require_roles
from app.core.errors import AppError
from app.core.security import CurrentUser
from app.schemas.college import (
    CohortCreate,
    CohortListResponse,
    CohortResponse,
    CollegeCreate,
    CollegeListResponse,
    CollegeResponse,
    InviteBatchCreate,
    InviteBatchResponse,
    InviteCodeItem,
    SeatListResponse,
    SeatResponse,
    cohort_view,
    college_view,
    seat_view,
)
from app.schemas.interview import (
    IssueListResponse,
    IssueResolveRequest,
    IssueResponse,
    TechnicalEventResponse,
    event_view,
)
from app.schemas.scheduling import ReconciliationResponse
from app.services import booking as booking_service
from app.services import colleges as college_service
from app.services import interviews as interview_service
from app.services import outbox as outbox_service

router = APIRouter(tags=["admin"])

AdminUser = Annotated[CurrentUser, Depends(require_roles("admin"))]


@router.get("/admin/whoami")
async def admin_whoami(user: AdminUser) -> dict[str, str | uuid.UUID]:
    """Guard-proof endpoint: only the admin role can reach it."""
    return {"id": user.id, "role": user.role}


@router.get("/admin/reconciliation", response_model=ReconciliationResponse)
async def reconciliation(session: SessionDep, _: AdminUser) -> ReconciliationResponse:
    """DoD query: every paid order owns exactly one credit, no orphan bookings."""
    return ReconciliationResponse(**await booking_service.reconciliation(session))


@router.post("/admin/maintenance/expire-holds")
async def expire_holds(session: SessionDep, _: AdminUser) -> dict[str, int]:
    """Run the hold reaper now. The cron script calls the same service."""
    released = await booking_service.expire_holds(session)
    return {"released": released}


@router.post("/admin/maintenance/dispatch-outbox")
async def dispatch_outbox(session: SessionDep, _: AdminUser) -> dict[str, int]:
    """Send due outbox rows. Locally this records the attempt and logs."""
    sent = await outbox_service.dispatch_pending(session)
    return {"sent": sent}


# --- colleges, cohorts, seats ------------------------------------------------


@router.get("/admin/colleges", response_model=CollegeListResponse)
async def list_colleges(session: SessionDep, _: AdminUser) -> CollegeListResponse:
    colleges = await college_service.list_colleges(session)
    items = [college_view(college) for college in colleges]
    return CollegeListResponse(items=items, count=len(items))


@router.post("/admin/colleges", status_code=201, response_model=CollegeResponse)
async def create_college(
    session: SessionDep, _: AdminUser, payload: CollegeCreate
) -> CollegeResponse:
    college = await college_service.create_college(
        session, name=payload.name, domain=payload.domain
    )
    return college_view(college)


@router.get("/admin/cohorts", response_model=CohortListResponse)
async def list_cohorts(
    session: SessionDep, _: AdminUser, college_id: uuid.UUID | None = None
) -> CohortListResponse:
    rows = await college_service.list_cohorts(session, college_id=college_id)
    items = [cohort_view(cohort, college_name) for cohort, college_name in rows]
    return CohortListResponse(items=items, count=len(items))


@router.post("/admin/cohorts", status_code=201, response_model=CohortResponse)
async def create_cohort(session: SessionDep, _: AdminUser, payload: CohortCreate) -> CohortResponse:
    cohort = await college_service.create_cohort(
        session, college_id=payload.college_id, name=payload.name
    )
    created, college_name = await college_service.get_cohort(session, cohort.id)
    return cohort_view(created, college_name)


@router.post(
    "/admin/cohorts/{cohort_id}/invites", status_code=201, response_model=InviteBatchResponse
)
async def create_invites(
    session: SessionDep, _: AdminUser, cohort_id: uuid.UUID, payload: InviteBatchCreate
) -> InviteBatchResponse:
    created = await college_service.create_invites(
        session, cohort_id=cohort_id, count=payload.count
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


@router.get("/admin/cohorts/{cohort_id}/seats", response_model=SeatListResponse)
async def list_cohort_seats(
    session: SessionDep, _: AdminUser, cohort_id: uuid.UUID
) -> SeatListResponse:
    await college_service.get_cohort(session, cohort_id)
    seats = await college_service.list_seats(session, cohort_id=cohort_id)
    items = [seat_view(seat) for seat in seats]
    return SeatListResponse(items=items, count=len(items))


@router.post("/admin/seats/{seat_id}/revoke", response_model=SeatResponse)
async def revoke_seat(session: SessionDep, _: AdminUser, seat_id: uuid.UUID) -> SeatResponse:
    seat = await college_service.revoke_seat(session, seat_id=seat_id)
    return seat_view(seat)


# --- interrupted sessions / technical issues ---------------------------------


@router.get("/admin/issues", response_model=IssueListResponse)
async def list_issues(
    session: SessionDep,
    _: AdminUser,
    status: str | None = None,
    limit: int = 100,
) -> IssueListResponse:
    if status is not None and status not in {"open", "reviewed", "restored", "dismissed"}:
        raise AppError("validation_error", "Unsupported issue status filter.", 422)
    rows = await interview_service.list_issues(session, status=status, limit=limit)
    items = [
        IssueResponse(
            **event_view(event).model_dump(),
            student_id=str(student_id),
            student_name=student_name,
        )
        for event, student_id, student_name in rows
    ]
    return IssueListResponse(items=items, count=len(items))


@router.post("/admin/issues/{issue_id}/resolve", response_model=TechnicalEventResponse)
async def resolve_issue(
    session: SessionDep, user: AdminUser, issue_id: uuid.UUID, payload: IssueResolveRequest
) -> TechnicalEventResponse:
    event = await interview_service.resolve_issue(
        session,
        issue_id=issue_id,
        admin_id=user.id,
        resolution_status=payload.resolution_status,
    )
    return event_view(event)
