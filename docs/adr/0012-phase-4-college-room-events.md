# 0012 — College invites, recording-off rooms, and technical events

- Status: Accepted
- Date: 2026-12-24

## Context

Phase 3 made a sponsored seat a valid way to fund a booking, but nothing could
create or claim a seat yet. Phase 4 adds the college path, the live interview
room, and the safety/attendance trail around an interview. Three rules from the
requirements shape the design:

1. A college must never read another college's cohorts or seats (`REQ-06`).
2. An interview room must never create a recording (`REQ-08`).
3. Connection drops and muted microphones are technical events with a human
   context note — never an automatic cheating score (`REQ-09`).

## Decisions

### Invite codes are hashed, shown once

`POST /college/cohorts/{id}/invites` (and the admin equivalent) generates random
`crk_…` codes, stores only `sha256(code)` in `seats.invite_code_hash`, and returns
the plaintext **once** in that response. Listing seats never returns the code or
hash. Redemption locks the seat row with `FOR UPDATE`; the same student
redeeming the same code again gets the same claimed seat, and anyone else gets
`409 seat_unavailable`.

Redeeming also sets the student profile's `college_id` to the cohort's college,
so college aggregate queries can include sponsored students without a new join
table. Admins and the student's own college can revoke an unused/claimed seat;
a used seat is already tied to a confirmed interview and cannot be revoked.

### College scoping is a route guard plus a query filter

Every college route is behind `require_roles("college")` and loads the cohort,
then checks `cohort.college_id == user.college_id`. A cross-college request gets
`403` before any rows are read; list endpoints filter by the caller's college in
SQL. This is the same defense-in-depth boundary as ADR 0002: RLS stays deny-all
for browser roles, FastAPI owns authorization.

### The room is ephemeral and recording is structurally impossible

`interview_rooms` stores one room per booking. Creation forces
`enable_recording: false` in the Daily request and a CHECK constraint
(`interview_rooms_recording_off`) ensures the database can never persist a
recording-enabled room. Without `DAILY_API_KEY` the API returns a clearly
labelled `stub` provider (`https://stub.daily.local/...` and `stub_token_…`) so
the full flow works locally.

Joining requires all of:

- caller is the booking's student or slot's interviewer;
- booking is `confirmed`;
- current time is between `start - INTERVIEW_JOIN_EARLY_MINUTES` and `end`;
- caller has a `no_recording` consent record for this booking.

A participant meeting token is minted per join; the interviewer token is the
owner. Existing unexpired rooms are reused so both participants land in the
same room.

### Technical events are a whitelist, not a risk score

`POST /interviews/{id}/events` accepts only `connection_lost`, `mic_muted`,
`tab_hidden`, `device_error`, and `reconnected`. The database has no columns for
gaze, noise, tab-switch penalties, or cheating scores, and the API response
never derives one. `POST /interviews/{id}/context` attaches a student's free-text
note to an event (or the caller's latest event). Admins list open issues and
resolve them as `reviewed`, `restored`, or `dismissed`; every resolution writes
an append-only `audit_log` row.

### Daily webhooks are insert-first

`POST /interviews/webhooks/daily` requires
`Authorization: Bearer <DAILY_WEBHOOK_SECRET>` and returns `503` when no secret
is configured. Events are inserted into `attendance_events` with a unique
`provider_event_id`; a replay returns `{"status": "duplicate"}`. A
`meeting.ended` event moves a confirmed booking to `completed`.

### Booking confirmations go through the outbox

Every confirmed booking (credit, seat, or captured payment) enqueues one
`booking_confirmed` row in the existing `outbox` table in the same transaction,
with a unique `dedupe_key` of `booking_confirmed:{booking_id}` so webhook or
booking replays cannot enqueue duplicates. Local dispatches record the attempt
and mark rows sent; wiring a real email provider is a deployment step.

## Consequences

- Invite leaks are limited to the single creation response; a database read
  cannot recover usable codes.
- Sponsored booking is ₹0 end to end and uses the Phase 3 seat funding path
  unchanged.
- Video recording cannot be enabled by a bad request or a stored flag.
- Interruption handling is reviewable by a human, with no automated penalty.
- Daily/email credentials remain optional for local and test runs; production
  turns them on through environment variables.
