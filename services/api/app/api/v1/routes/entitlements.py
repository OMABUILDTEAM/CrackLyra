from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.api.deps import SessionDep, require_roles
from app.core.security import CurrentUser
from app.core.timezones import iso_utc
from app.schemas.scheduling import EntitlementItem, EntitlementSummary
from app.services import entitlements as ledger

router = APIRouter(prefix="/entitlements", tags=["payments"])

StudentUser = Annotated[CurrentUser, Depends(require_roles("student"))]


@router.get("", response_model=EntitlementSummary)
async def list_entitlements(session: SessionDep, user: StudentUser) -> EntitlementSummary:
    """What the student can spend right now, plus the ledger behind it."""
    rows = await ledger.for_student(session, user.id)
    available = await ledger.available_count(session, user.id)
    return EntitlementSummary(
        available=available,
        items=[
            EntitlementItem(
                id=str(row.id),
                source=row.source,
                status=row.status,
                consumed_booking_id=(
                    str(row.consumed_booking_id) if row.consumed_booking_id else None
                ),
                created_at=iso_utc(row.created_at),
            )
            for row in rows
        ],
    )
