# CrackLyra API

FastAPI backend for CrackLyra. Phase 0 built the foundation: configuration,
logging, error contract, JWT verification, role guards, database session layer,
SQL schema, health endpoints, tests, and CI. Phase 1 adds the prototype spine:
résumé upload/scan/export with a one-free-export allowance, and Razorpay
test-mode payments. Phase 2 adds résumé intelligence: grounded AI suggestions
that may rewrite existing text but can never introduce a fact, with a
deterministic rule engine behind them when no model is available. Phase 3 adds
interviewer availability, the booking state machine, and money: a slot is held
for ten minutes, paid for through a validated Razorpay event, and funded by
exactly one credit in the entitlement ledger. Phase 4 adds college cohorts and
hashed invites, ₹0 sponsored bookings, recording-off interview rooms with
consent, technical interruption events, Daily attendance webhooks, and an
outbox for booking confirmations.

## Requirements

- [uv](https://docs.astral.sh/uv/) (manages Python 3.12 automatically)
- PostgreSQL 16 — either the portable binaries this repo can download, an
  existing local server, or a Supabase database

Docker is not required for local development.

## Quick start

```bash
cd services/api

# Install dependencies (creates .venv with Python 3.12)
uv sync --all-groups

# Download/extract portable PostgreSQL 16, initialize, migrate, seed, mint tokens
uv run python scripts/dev_db.py init

# Run the API
uv run uvicorn app.main:app --reload --port 8000
```

`dev_db.py init` prints the `DATABASE_URL`, `SUPABASE_JWT_SECRET`, and one dev
token per role. Export the environment lines before starting uvicorn, or copy
`.env.example` to `.env` and fill in the values.

If the PostgreSQL zip is not present, download
`postgresql-16.9-1-windows-x64-binaries.zip` from
[EnterpriseDB](https://www.enterprisedb.com/download-postgresql-binaries) and
save it as `<repo>/.localdb/pg16.zip`, then run `dev_db.py setup`.

Already have a database? Skip the lifecycle commands and set `DATABASE_URL`
(`postgres://` URLs are normalized to `postgresql+asyncpg://`), then run:

```bash
uv run python scripts/dev_db.py migrate
uv run python scripts/dev_db.py seed
```

Other local commands: `start`, `stop`, `reset`, `url`.

## Tests

```bash
uv run pytest
```

The suite rebuilds the `public` and `auth` schemas once per session, applies
every SQL migration, seeds four demo profiles, and runs unit + integration tests
against the ASGI app. Point it at a different server with
`TEST_DATABASE_URL=postgresql+asyncpg://...`.

Quality gates:

```bash
uv run ruff check app tests scripts
uv run ruff format --check app tests scripts
uv run mypy
```

## API contract

`openapi.json` is committed. Regenerate it after changing routes or schemas:

```bash
uv run python -m scripts.export_openapi
```

CI fails when the generated file differs from the committed one.

Endpoints today:

| Method | Path | Notes |
| :--- | :--- | :--- |
| `GET` | `/healthz` | Liveness; includes app version |
| `GET` | `/readyz` | Readiness; checks the database |
| `GET` | `/api/v1/me` | Authenticated profile (role from `profiles`) |
| `GET` | `/api/v1/admin/whoami` | Admin-only guard proof |
| `POST` | `/api/v1/resumes` | Upload a text-based PDF (multipart `file`) |
| `POST` | `/api/v1/resumes/scratch` | Create a résumé from typed text |
| `GET` | `/api/v1/resumes` | List the caller's résumés |
| `GET` | `/api/v1/resumes/{id}` | Read one résumé |
| `PATCH` | `/api/v1/resumes/{id}` | Edit text or structured JSON |
| `POST` | `/api/v1/resumes/{id}/scan` | Readability + section + JD-match scan |
| `GET` | `/api/v1/resumes/{id}/scans/latest` | Most recent scan |
| `POST` | `/api/v1/resumes/{id}/suggestions` | Generate a grounded suggestion batch |
| `GET` | `/api/v1/resumes/{id}/suggestions` | Latest persisted batch |
| `POST` | `/api/v1/resumes/{id}/suggestions/{sid}/feedback` | Record accept/dismiss per suggestion |
| `GET` | `/api/v1/admin/metrics/suggestions` | Acceptance metrics (admin only) |
| `POST` | `/api/v1/resumes/{id}/export` | Build an ATS-friendly PDF |
| `GET` | `/api/v1/resumes/{id}/exports/{export_id}/download` | Re-download a previous export |
| `POST` | `/api/v1/payments/orders` | Create a test-mode Razorpay order |
| `GET` | `/api/v1/payments/orders/{id}` | Read one order |
| `POST` | `/api/v1/payments/orders/{id}/simulate-capture` | Local/test only: confirm a stub capture |
| `POST` | `/api/v1/payments/verify` | Verify the checkout signature |
| `POST` | `/api/v1/payments/webhook` | HMAC-verified Razorpay webhook |
| `POST` | `/api/v1/slots` | Publish an availability window (interviewer) |
| `GET` | `/api/v1/slots` | List bookable slots, soonest first |
| `GET` | `/api/v1/slots/mine` | An interviewer's own slots |
| `GET` | `/api/v1/slots/{id}` | Read one slot |
| `PATCH` | `/api/v1/slots/{id}` | Move or resize an unbooked slot |
| `DELETE` | `/api/v1/slots/{id}` | Soft-cancel an unbooked slot |
| `POST` | `/api/v1/bookings` | Hold a slot and fund it by credit, seat, or payment |
| `GET` | `/api/v1/bookings` | The student's bookings |
| `GET` | `/api/v1/bookings/interviewer` | Bookings against the caller's slots |
| `GET` | `/api/v1/bookings/{id}` | Read one booking (student, interviewer, admin) |
| `POST` | `/api/v1/bookings/{id}/cancel` | Cancel a future interview and return the credit |
| `GET` | `/api/v1/entitlements` | Available interview credits and their ledger |
| `GET` | `/api/v1/admin/reconciliation` | Paid orders vs credits; orphan check (admin) |
| `POST` | `/api/v1/admin/maintenance/expire-holds` | Run the hold reaper now (admin) |
| `POST` | `/api/v1/admin/maintenance/dispatch-outbox` | Dispatch due outbox notifications (admin) |
| `GET/POST` | `/api/v1/admin/colleges` | List/create colleges (admin) |
| `GET/POST` | `/api/v1/admin/cohorts` | List/create cohorts (admin) |
| `POST` | `/api/v1/admin/cohorts/{id}/invites` | Generate hashed invite codes (admin) |
| `GET` | `/api/v1/admin/cohorts/{id}/seats` | List seats without codes (admin) |
| `POST` | `/api/v1/admin/seats/{id}/revoke` | Revoke an unused/claimed seat (admin) |
| `GET` | `/api/v1/admin/issues` | Technical events needing review (admin) |
| `POST` | `/api/v1/admin/issues/{id}/resolve` | Mark issue reviewed/restored/dismissed (admin) |
| `GET/POST` | `/api/v1/college/cohorts` | The caller's college cohorts |
| `POST` | `/api/v1/college/cohorts/{id}/invites` | Generate invite codes for own cohort |
| `GET` | `/api/v1/college/cohorts/{id}/seats` | Own cohort seats |
| `GET` | `/api/v1/college/cohorts/{id}/progress` | Aggregate seat/booking progress |
| `POST` | `/api/v1/invites/redeem` | Student claims a sponsored seat from a code |
| `GET` | `/api/v1/interviews/{booking_id}` | Interview overview and room metadata |
| `POST` | `/api/v1/interviews/{booking_id}/consent` | Record no-recording consent |
| `POST` | `/api/v1/interviews/{booking_id}/join` | Join within time window and after consent |
| `POST` | `/api/v1/interviews/{booking_id}/events` | Log whitelisted technical event |
| `POST` | `/api/v1/interviews/{booking_id}/context` | Attach interruption context note |
| `POST` | `/api/v1/interviews/webhooks/daily` | Daily attendance webhook (secret header) |

### Résumé flow

1. Upload a **text-based** PDF or create a scratch résumé. Image-only PDFs are
   rejected with `unreadable_pdf`; OCR is out of scope for Release 1.
2. `scan` returns readability, detected/missing sections, and JD keyword match.
   The score is labelled `estimate` on purpose and is never presented as a real
   ATS verdict.
3. `export` renders a single-column PDF and spends the one free export. The
   allowance is keyed to `export_allowances`, so re-downloading the **same**
   résumé costs nothing; a different résumé returns `409
   allowance_exhausted`.

Downloads are served by the API (`signed_url` is `null` for local storage), so
`download_url` points at the authenticated download route. On Supabase the
response carries a short-lived signed URL instead.

### Suggestions

`POST /resumes/{id}/suggestions` builds one batch, stores it, and returns it.
Two rules govern the output:

- **Nothing may be invented.** Every proposal is checked against the résumé's own
  text before it is stored: a new number, employer, technology, degree, or
  citation is removed. A proposal that only partly survives is returned as
  `partially_grounded`; one that adds more than it keeps is `rejected` and
  dropped. If the whole batch fails, the deterministic engine takes over.
- **AI is optional.** With `GEMINI_API_KEY` set the model is asked for structured
  JSON; without it (or on timeout, 5xx, safety block, or malformed output) the
  response falls back to rule-based findings with `fallback: true` and a
  `notice` explaining the downgrade. The status code is 200 either way.

Each suggestion carries a stable `key` derived from its content. Feedback is an
upsert on `(suggestion_id, suggestion_key)`, so toggling accept → dismiss updates
one row instead of counting twice; `GET /admin/metrics/suggestions` reports
acceptance against those rows.

See [ADR 0010](../../docs/adr/0010-grounded-suggestions.md) for the grounding
contract and its trade-offs.

### Payments

Without `RAZORPAY_KEY_ID`/`RAZORPAY_KEY_SECRET` the order endpoint returns
`stub: true` plus a `stub_...` order id so the frontend can build checkout
locally. With keys set, orders are created against the Razorpay test API and
`/verify` checks the `order_id|payment_id` HMAC **and** that the order id matches
the order being verified. Webhooks are insert-first on
`payment_events.razorpay_event_id`, so replays answer
`{"status": "duplicate"}`.

### Booking flow

A slot has at most one active booking; the partial unique index and the GiST
exclusion constraints decide races, so exactly one of two simultaneous requests
wins and the loser gets `409 slot_unavailable`.

- `funding: "entitlement"` spends an existing credit and confirms immediately.
- `funding: "seat"` mints a `sponsored_seat` credit from the claimed seat and
  confirms at ₹0.
- `funding: "payment"` creates a pending order tied to the booking and holds the
  slot for `SLOT_HOLD_MINUTES`. `payment.captured` (or `/verify`) mints the
  credit and confirms; `payment.failed` releases the slot; a refund revokes an
  unspent credit. Capture events are checked against the order's amount and
  currency before anything is confirmed.

A hold that lapses is released by `scripts/reap_holds.py` (run it from cron) or
lazily when the slot is booked again. `Idempotency-Key` on `POST /bookings` and
`POST /payments/orders` replays the first response instead of booking twice.
`simulate-capture` is the local/test shortcut when no Razorpay keys exist.

See [ADR 0011](../../docs/adr/0011-booking-state-machine.md).

### College cohorts and invites

Admin or a college coordinator creates a cohort and generates invite codes. Only
a `sha256` hash is stored; the plaintext `crk_…` code is returned once. A student
redeems the code to claim a seat, then books any open slot with
`funding: "seat"` and `seat_id` for ₹0. College routes are scoped to the caller's
`college_id`; a cross-college cohort returns `403`.

### Interview rooms and technical events

Joining a confirmed booking requires a `no_recording` consent record for that
participant and happens only from `INTERVIEW_JOIN_EARLY_MINUTES` before the start
until the end. Rooms are reused per booking and tokens are minted per join.
Recording is forced off in code and by the `interview_rooms_recording_off` check
constraint. Without `DAILY_API_KEY` the API returns a labelled stub room/token.

Technical events (`connection_lost`, `mic_muted`, `tab_hidden`, `device_error`,
`reconnected`) are logged with optional metadata and a student context note;
admin issues can be resolved as `reviewed`, `restored`, or `dismissed` with an
audit row. There is no derived cheating score anywhere in the schema or API.
Confirmed bookings enqueue one deduplicated `booking_confirmed` outbox row.

See [ADR 0012](../../docs/adr/0012-phase-4-college-room-events.md).

Every error uses one envelope:

```json
{
  "error": {
    "code": "forbidden",
    "message": "You do not have access to this resource",
    "details": {},
    "request_id": "req_..."
  }
}
```

Send `X-Request-ID` to correlate logs; the API echoes it back.

## Smoke test

With the API running locally:

```bash
uv run python scripts/smoke.py --base-url http://127.0.0.1:8000
```

## Environment variables

| Variable | Required | Purpose |
| :--- | :--- | :--- |
| `APP_ENV` | no | `local`, `test`, `staging`, `production` |
| `DATABASE_URL` | yes | Runtime connection string (pooled on Supabase) |
| `DATABASE_DIRECT_URL` | no | Direct connection for migrations/jobs |
| `SUPABASE_URL` | prod | Enables JWKS verification; required outside local |
| `SUPABASE_JWT_SECRET` | local/test | HS256 fallback for local tokens |
| `SUPABASE_ANON_KEY` | no | Frontend-facing public key |
| `SUPABASE_SERVICE_ROLE_KEY` | no | Server-only Supabase admin calls |
| `API_CORS_ORIGINS` | no | Comma-separated allowed origins |
| `STORAGE_BACKEND` | no | `local` (default) or `supabase` |
| `STORAGE_LOCAL_ROOT` | no | Directory for `local` storage (default `.localdb/storage`) |
| `STORAGE_BUCKET_RESUMES` | no | Private résumé bucket name |
| `SIGNED_URL_TTL_SECONDS` | no | Signed-URL lifetime for Supabase downloads |
| `MAX_UPLOAD_BYTES` | no | Upload ceiling (default 5 MB) |
| `EXPORT_ALLOWANCE_FREE` | no | Free exports per student (default 1) |
| `RAZORPAY_KEY_ID` | no | Enables real test-mode orders when set |
| `RAZORPAY_KEY_SECRET` | no | Checkout signature secret |
| `RAZORPAY_WEBHOOK_SECRET` | no | Webhook HMAC secret |
| `RAZORPAY_AMOUNT_PAISE` | no | Price in paise (default 49900 = ₹499) |
| `GEMINI_API_KEY` | no | Enables the AI editor; blank means rules-only |
| `GEMINI_MODEL` | no | Model id (default `gemini-2.0-flash`) |
| `GEMINI_BASE_URL` | no | REST base URL (default Google `v1beta`) |
| `GEMINI_TIMEOUT_SECONDS` | no | Per-call timeout (default 20) |
| `GEMINI_MAX_RETRIES` | no | Retries for 408/429/5xx (default 2) |
| `GEMINI_RETRY_BACKOFF_SECONDS` | no | Base delay, doubled per attempt (default 0.5) |
| `GEMINI_BREAKER_FAILURES` | no | Consecutive failures before the breaker opens (default 5) |
| `GEMINI_BREAKER_RESET_SECONDS` | no | Cooldown before a probe call (default 60) |
| `SLOT_HOLD_MINUTES` | no | Booking hold window (default 10) |
| `DAILY_API_KEY` | no | Enables real Daily rooms; blank returns a stub room |
| `DAILY_BASE_URL` | no | Daily REST base URL (default `https://api.daily.co/v1`) |
| `DAILY_WEBHOOK_SECRET` | no | Required `Authorization: Bearer` secret for Daily webhooks |
| `DAILY_ROOM_GRACE_MINUTES` | no | Room lifetime after interview end (default 30) |
| `INTERVIEW_JOIN_EARLY_MINUTES` | no | How early a room opens (default 15) |
| `LOG_LEVEL` | no | `DEBUG`, `INFO`, `WARNING`, `ERROR` |

Configuration fails fast: staging/production require `SUPABASE_URL`,
`STORAGE_BACKEND=supabase`, and `SUPABASE_SERVICE_ROLE_KEY`; every non-test
environment requires `DATABASE_URL`.

## Layout

```text
services/api/
├── app/
│   ├── api/            # dependencies (auth/role guards) and v1 routes
│   ├── core/           # config, logging, errors, middleware, pagination, security
│   ├── db/             # async engine/session and typed models
│   ├── schemas/        # request/response models and shared envelopes
│   ├── services/       # storage, PDF, ATS, export, Razorpay, suggestions, scheduling, colleges, Daily, outbox
│   ├── factory.py      # app assembly (middleware, routers, lifespan)
│   └── main.py         # uvicorn entrypoint
├── scripts/            # local DB lifecycle, seed, OpenAPI export, smoke test
├── tests/              # unit + integration suite and the local auth shim
├── Dockerfile
└── pyproject.toml
```

## Database rules

- Schema lives in `supabase/migrations/*.sql`. The API never calls
  `create_all()`.
- Migrations are append-only. Fix forward with a new numbered file.
- RLS is deny-all; the service role bypasses it and FastAPI enforces
  authorization. See [ADR 0002](../../docs/adr/0002-rls-deny-all-api-authz.md).
- Roles live in `profiles.role`, never in JWT `user_metadata`.
- Booking and slot races are decided by PostgreSQL constraints (exclusion
  constraints and partial unique indexes), not application locks.
- A booking is funded by exactly one ledger row. `UNIQUE (source, source_ref_id)`
  makes a replayed payment mint once; `entitlements_consumed_booking_uidx` makes
  a booking consume at most one credit. See
  [ADR 0011](../../docs/adr/0011-booking-state-machine.md).
- Every AI suggestion is grounded against the résumé before it is stored, and
  the fallback engine cannot emit claims. See
  [ADR 0010](../../docs/adr/0010-grounded-suggestions.md).
- Invite codes are stored only as `sha256` hashes; interview rooms have a
  database check forcing `recording_enabled = false`; outbox rows carry a unique
  `dedupe_key`. See
  [ADR 0012](../../docs/adr/0012-phase-4-college-room-events.md).

## Deployment

`render.yaml` at the repo root builds this Dockerfile and health-checks
`/healthz`. Set the Supabase and CORS variables as Render secrets. Migrations
are applied out-of-band with `dev_db.py migrate --database-url ...` against the
direct (non-pooled) Supabase connection.
