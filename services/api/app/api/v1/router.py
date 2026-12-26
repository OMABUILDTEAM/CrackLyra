from fastapi import APIRouter

from app.api.v1.routes import (
    admin,
    bookings,
    college,
    entitlements,
    interviews,
    me,
    payments,
    resumes,
    slots,
    suggestions,
)

api_router = APIRouter()
api_router.include_router(me.router)
api_router.include_router(admin.router)
api_router.include_router(college.router)
api_router.include_router(resumes.router)
api_router.include_router(suggestions.router)
api_router.include_router(suggestions.admin_router)
api_router.include_router(slots.router)
api_router.include_router(bookings.router)
api_router.include_router(entitlements.router)
api_router.include_router(payments.router)
api_router.include_router(interviews.router)
