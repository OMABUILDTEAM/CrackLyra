from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends

from app.api.deps import SessionDep, require_roles
from app.core.security import CurrentUser
from app.schemas.scheduling import ReconciliationResponse
from app.services import booking as booking_service

router = APIRouter(tags=["admin"])

AdminUser = Annotated[CurrentUser, Depends(require_roles("admin"))]


@router.get("/admin/whoami")
async def admin_whoami(user: AdminUser) -> dict[str, str | UUID]:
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
