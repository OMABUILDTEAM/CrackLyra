from __future__ import annotations

import uuid
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import SessionDep, get_current_user, require_roles
from app.core.errors import not_found
from app.core.security import CurrentUser
from app.core.timezones import as_utc
from app.schemas.scheduling import (
    SlotCreate,
    SlotListResponse,
    SlotResponse,
    SlotUpdate,
    slot_view,
)
from app.services import slots as slots_service

router = APIRouter(prefix="/slots", tags=["scheduling"])

InterviewerUser = Annotated[CurrentUser, Depends(require_roles("interviewer"))]
AnyUser = Annotated[CurrentUser, Depends(get_current_user)]


@router.post("", status_code=201, response_model=SlotResponse)
async def create_slot(
    session: SessionDep, user: InterviewerUser, payload: SlotCreate
) -> SlotResponse:
    """Publish one availability window. Overlap is rejected by the database."""
    slot, name = await slots_service.create_slot(
        session,
        interviewer_id=user.id,
        start_at=payload.start_at,
        end_at=payload.end_at,
    )
    return slot_view(slot, name)


@router.get("", response_model=SlotListResponse)
async def list_slots(
    session: SessionDep,
    _: AnyUser,
    interviewer_id: uuid.UUID | None = None,
    from_at: datetime | None = Query(default=None, alias="from"),
    to_at: datetime | None = Query(default=None, alias="to"),
    limit: int = Query(default=50, ge=1, le=200),
) -> SlotListResponse:
    """Bookable slots, soonest first. Lapsed holds are released before reading."""
    rows = await slots_service.list_open_slots(
        session,
        interviewer_id=interviewer_id,
        from_at=as_utc(from_at) if from_at else None,
        to_at=as_utc(to_at) if to_at else None,
        limit=limit,
    )
    items = slots_service.views(rows)
    return SlotListResponse(items=items, count=len(items))


@router.get("/mine", response_model=SlotListResponse)
async def list_my_slots(session: SessionDep, user: InterviewerUser) -> SlotListResponse:
    """Every slot the interviewer owns, including held and booked ones."""
    items = slots_service.views(await slots_service.list_own_slots(session, user.id))
    return SlotListResponse(items=items, count=len(items))


@router.get("/{slot_id}", response_model=SlotResponse)
async def get_slot(session: SessionDep, _: AnyUser, slot_id: uuid.UUID) -> SlotResponse:
    row = await slots_service.get_slot(session, slot_id)
    if row is None:
        raise not_found("Slot not found")
    return slot_view(*row)


@router.patch("/{slot_id}", response_model=SlotResponse)
async def update_slot(
    session: SessionDep,
    user: InterviewerUser,
    slot_id: uuid.UUID,
    payload: SlotUpdate,
) -> SlotResponse:
    slot, name = await slots_service.update_slot(
        session,
        slot_id=slot_id,
        interviewer_id=user.id,
        start_at=payload.start_at,
        end_at=payload.end_at,
    )
    return slot_view(slot, name)


@router.delete("/{slot_id}", response_model=SlotResponse)
async def cancel_slot(
    session: SessionDep, user: InterviewerUser, slot_id: uuid.UUID
) -> SlotResponse:
    """Soft-cancel an unbooked slot; history is kept for the interviewer."""
    slot, name = await slots_service.cancel_slot(session, slot_id=slot_id, interviewer_id=user.id)
    return slot_view(slot, name)
