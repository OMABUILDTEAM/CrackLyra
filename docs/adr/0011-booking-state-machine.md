# 0011 — Booking state machine and money invariants

- Status: Accepted
- Date: 2026-12-14

## Context

Phase 1 shipped standalone Razorpay orders that could mark themselves paid, but an
order had no link to a specific interview. Phase 3 needs a student to hold a slot
while paying, confirm it exactly once, and never be charged twice or lose a payment
because a hold lapsed. The pre-authored schema already had `slots`, `bookings`, the
entitlement ledger, and the exclusion constraints from ADR 0005; what was missing
was the ordering of writes and the meaning of "funded".

The cases that must hold under real concurrency:

1. Two students tap the same open slot. Exactly one gets it.
2. One student double-taps "Book" on a flaky connection. Exactly one booking and
   one order exist.
3. A payment webhook arrives twice, or arrives after its hold expired.
4. A paid order must always produce exactly one interview credit.

## Decisions

### The database decides the slot winner

`bookings_active_slot_uidx` (partial unique on `slot_id` where status is active)
and `bookings_no_student_overlap` (GiST exclusion on the student's time range)
already express the rules. The service takes `SELECT … FOR UPDATE` on the slot,
re-reads it with `populate_existing`, and only then writes. It does **not**
pre-check availability and then insert: that pattern loses races. Constraint
violations are translated to `409 slot_unavailable` / `conflict`, never a 500.

### Funding is always an entitlement

There are three funding paths, but they converge on one ledger row:

- **Credit**: lock the student's oldest `available` entitlement (`FOR UPDATE`),
  consume it in the same transaction as the booking.
- **Payment**: write a `pending` order linked to the booking, hold the slot for
  `SLOT_HOLD_MINUTES` (default 10), and confirm only when a captured payment or a
  verified checkout signature mints the entitlement.
- **Sponsored seat**: mint a `sponsored_seat` entitlement whose
  `source_ref_id` is the seat id, consume it immediately, and mark the seat used.
  This satisfies `bookings_entitlement_required` without a special case in the
  constraint.

`UNIQUE (source, source_ref_id)` means a replayed webhook mints one credit;
`entitlements_consumed_booking_uidx` (migration 0013) means one booking never
consumes two credits.

### Holds expire lazily and by reaper

A `pending_payment` booking owns a slot only until `hold_expires_at`. Release
happens in two places: when the same slot is booked again (`_expire_slot_if_stale`)
and in `POST /admin/maintenance/expire-holds` /
`scripts/reap_holds.py`, which uses `FOR UPDATE SKIP LOCKED` so concurrent reapers
do not fight. Expiry cancels the booking with `cancel_reason = 'hold_expired'`,
marks its pending orders `failed`, and reopens the slot.

A confirmed booking is never expired by a stale timestamp: the payment may have
landed while the hold was ticking down.

### Money is validated, not just signed

- `/payments/verify` now checks that the signature's `razorpay_order_id` matches
  the order being verified, not merely that the HMAC is valid.
- The webhook stores the payment id on the order so refund events—which carry a
  `payment_id`, not an `order_id`—can be matched back.
- Capture events are compared against the order's `amount_paise` and `INR`
  currency. A mismatch is recorded and acknowledged with 200 but **does not**
  confirm the booking or mint a credit.
- `payment.captured` and `order.paid` confirm; `payment.failed` and
  `order.expired` release; `refund.processed` and `payment.refunded` revoke an
  unspent credit. A refund against an already-consumed credit is logged for a
  human, not silently used to cancel an interview.

### Idempotency-Key is stored with the response

`POST /bookings` and `POST /payments/orders` accept an optional
`Idempotency-Key`. The first request claims the key, the finished response is
stored, later identical requests replay it byte-for-byte, and the same key with a
different body is a 409. Claims are committed immediately so a concurrent
duplicate sees the in-flight row instead of racing the original. A failed request
releases its claim.

### Reads derive funding, writes do not guess

`booking.funding` is not a column. It is derived: a seat id means `seat`, an
order linked to the booking means `payment`, otherwise the booking was paid for
from a standing credit. Fewer denormalised states means fewer states that can
disagree.

### Local capture simulation is fenced

`POST /payments/orders/{id}/simulate-capture` exists so the demo and smoke test
can drive the full state machine without Razorpay keys. It is reachable only when
`APP_ENV` is `local`/`test` **and** Razorpay is not configured. Staging and
production return 404.

## Consequences

- A late payment on an expired hold keeps a standing credit instead of the money
  being lost. The student can book another slot without contacting support.
- Cancelling a future interview returns the credit and the seat. Cancelling after
  the start time does not; the interviewer's time is already spent.
- `GET /admin/reconciliation` answers the DoD directly: paid orders without a
  credit, funded bookings without a credit, and stale holds still parked.
- The reaper is a cron-shaped script, not an in-process timer. Multiple API
  replicas do not each run a scheduler.
- Seat funding depends on Phase 4's invite/claim tooling, but the ₹0 booking path
  is already exercised by tests with a directly seeded claimed seat.
