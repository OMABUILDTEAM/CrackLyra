# CrackLyra Technical Requirements & Architecture (TRD)

**Status:** Active Backend Build (Synced with `OMABUILDTEAM/CrackLyra` on 18 Dec 2026) | **Source:** [01-product-requirements.md](./01-product-requirements.md) and `docs/adr/`  
**Related Docs:** [01-product-requirements.md](./01-product-requirements.md) | [02-portals-and-workflows.md](./02-portals-and-workflows.md) | [04-delivery-and-testing.md](./04-delivery-and-testing.md)

> **Current Repo Reality (18 Dec 2026):** `services/api/` (FastAPI) has Phase 0–2 merged on `dev` and Phase 3 on `feat/phase-3-booking-payments`, backed by SQL migrations `0001`–`0013` and ADRs `0001`–`0011`. `apps/web/` (Next.js) still contains placeholder `.gitkeep` folders only.

---

## 1. System Diagram

```mermaid
flowchart TB
    Public["Public Website & Sign-In"] --> AuthCheck["Check User Role (Supabase Auth + FastAPI)"]
    AuthCheck --> Student["Student Portal"]
    AuthCheck --> Interviewer["Interviewer Portal"]
    AuthCheck --> Admin["Admin Portal"]
    AuthCheck --> College["College Portal"]

    Student & Interviewer & Admin & College --> NextJS["Next.js Web Application (Planned host: Vercel)"]
    NextJS --> FastAPI["FastAPI Backend (Planned host: Render)\nRésumé checks, bookings, retries, payments, feedback"]

    FastAPI --> Supabase["Supabase\nAuth, Postgres DB, Private CV Storage"]
    FastAPI --> Razorpay["Razorpay\nINR Payments & Webhooks"]
    FastAPI --> Daily["Daily (Proposed)\nEmbedded Live Video (Recording OFF)"]
    FastAPI --> Gemini["Gemini (Proposed)\nGrounded Résumé Edits & Feedback Drafts"]
```

---

## 2. Actual Repository Folder Tree (`CrackLyra`)

```text
CrackLyra/
├── docs/
│   ├── adr/                      # Architecture Decision Records (0001–0011)
│   └── cracklyra/                 # PRD, UI/UX & App Flow, TRD, Delivery & QA docs
├── apps/
│   └── web/                      # Next.js (App Router) — placeholder folders only (.gitkeep)
│       ├── app/
│       │   ├── (public)/         # Landing, waitlist, mock jobs, sign-in
│       │   ├── student/          # Student portal pages
│       │   ├── interviewer/      # Interviewer portal pages
│       │   ├── admin/            # Admin portal pages
│       │   └── college/          # College portal pages
│       ├── components/           # Shared UI, device check, PDF preview
│       └── lib/                  # API client, Supabase auth helper, IST formatter
├── services/
│   └── api/                      # FastAPI backend (Python 3.12 + uv + Ruff + Mypy)
│       ├── app/
│       │   ├── main.py           # FastAPI entry point
│       │   ├── factory.py        # App factory, middleware, error handlers
│       │   ├── core/             # Config, security (JWT/RBAC), pagination, timezones
│       │   ├── api/v1/routes/    # admin, bookings, entitlements, health, me, payments, resumes, slots, suggestions
│       │   ├── db/models/        # audit, college, commerce, enums, profile, resume, scheduling
│       │   ├── schemas/          # ats, common, me, resume, scheduling, suggestions
│       │   └── services/         # ats, booking, checkout, entitlements, export, gemini, grounding, idempotency, pdf, razorpay, rules, slots, storage, suggestions
│       ├── scripts/              # dev_db.py (portable PG16), seed_dev.py, export_openapi.py, smoke.py
│       └── tests/                # Pytest suite (auth, bookings, payments, resumes, grounding, rules, constraints)
├── supabase/
│   └── migrations/               # SQL-first migrations (0001–0013: schema, RLS deny-all, storage, booking_payments)
└── render.yaml                   # Render free-plan API deployment config
```

---

## 3. Route-to-File Mapping (Frontend)

| Portal | Browser Route | Proposed Next.js File |
| :--- | :--- | :--- |
| **Public** | `/` and `/login` | `apps/web/app/(public)/page.tsx`, `login/page.tsx` |
| **Student** | `/student` | `apps/web/app/student/page.tsx` |
| **Student** | `/student/resume` | `apps/web/app/student/resume/page.tsx` |
| **Student** | `/student/ats` | `apps/web/app/student/ats/page.tsx` |
| **Student** | `/student/booking` | `apps/web/app/student/booking/page.tsx` |
| **Student** | `/student/device-check` | `apps/web/app/student/device-check/page.tsx` |
| **Student** | `/student/room/[bookingId]` | `apps/web/app/student/room/[bookingId]/page.tsx` |
| **Student** | `/student/billing` | `apps/web/app/student/billing/page.tsx` |
| **Student** | `/student/feedback` | `apps/web/app/student/feedback/page.tsx` |
| **Interviewer** | `/interviewer` | `apps/web/app/interviewer/page.tsx` |
| **Interviewer** | `/interviewer/availability` | `apps/web/app/interviewer/availability/page.tsx` |
| **Interviewer** | `/interviewer/room/[bookingId]` | `apps/web/app/interviewer/room/[bookingId]/page.tsx` |
| **Interviewer** | `/interviewer/reviews` | `apps/web/app/interviewer/reviews/page.tsx` |
| **Admin** | `/admin` | `apps/web/app/admin/page.tsx` |
| **Admin** | `/admin/payments` | `apps/web/app/admin/payments/page.tsx` |
| **Admin** | `/admin/issues` | `apps/web/app/admin/issues/page.tsx` |
| **Admin** | `/admin/colleges` | `apps/web/app/admin/colleges/page.tsx` |
| **College** | `/college` | `apps/web/app/college/page.tsx` |
| **College** | `/college/cohorts` | `apps/web/app/college/cohorts/page.tsx` |

---

## 4. Responsibilities & Data Boundaries

* **Browser (Next.js):** Renders UI, runs camera/mic device checks, displays IST times, opens Razorpay Checkout, and embeds the Daily video room. Never trusts client-side role checks or price calculations.
* **Backend API (FastAPI):** Enforces all business rules (`REQ-01` to `REQ-10`), verifies Supabase JWTs (*JSON Web Tokens*, signed login proofs), checks free export allowances, locks interview slots, verifies Razorpay webhooks, and calls Gemini/Daily.
* **Database (Supabase Postgres):** Stores all structured records using **RLS** (*Row-Level Security*, database rules that block users from reading rows they do not own).
* **Private File Storage (Supabase Storage):** Stores uploaded CVs and exported PDFs in a **private bucket**. Files are accessed only via short-lived **signed URLs** generated by FastAPI after checking permissions.
* **External Providers (What Each Receives):**
  * **Razorpay:** Order amount in paise (INR × 100), internal `order_id`, student email/phone for receipt. Never receives CVs or interview notes.
  * **Daily (Proposed):** Ephemeral room name, participant display name (e.g., "Priya" and "Interviewer"), and `enable_recording: false` (`REQ-08`).
  * **Gemini (Proposed):** Extracted résumé text + pasted JD (for ATS suggestions), or interviewer notes + scorecard (for feedback drafts). Configured with no training on user data where supported.

---

## 5. Page-to-API & Data Mapping

| Core Page | FastAPI Endpoint | Main Postgres Record(s) | Permission Check |
| :--- | :--- | :--- | :--- |
| **Student Dashboard** | `GET /api/student/summary` | `resume_versions`, `bookings`, `attempts` | Valid JWT + `role == 'student'` |
| **Résumé Builder / Export** | `POST /api/resumes/upload`, `POST /api/resumes/{id}/export` | `resume_versions`, `export_allowances` | Owner `student_id == current_user.id` |
| **ATS Review** | `POST /api/resumes/{id}/scan` | `resume_versions` | Owner `student_id == current_user.id` |
| **Booking & Retry** | `GET /api/slots`, `POST /api/bookings` | `slots`, `bookings`, `seats`, `attempts` | `student` role + valid seat or paid order |
| **Billing** | `POST /api/payments/order`, `POST /api/payments/webhook` | `orders`, `payment_events` | Owner for order; Razorpay HMAC signature for webhook |
| **Interview Room** | `POST /api/interviews/{id}/join`, `POST /api/interviews/{id}/events` | `bookings`, `attempts`, `technical_events`, `consent_records` | Assigned `student` or `interviewer` only |
| **Interviewer Review** | `POST /api/feedback/{attemptId}/draft`, `POST /api/feedback/{attemptId}/publish` | `feedback`, `attempts` | Assigned `interviewer` only |
| **Admin Operations** | `GET/POST /api/admin/issues`, `/api/admin/colleges` | `technical_events`, `bookings`, `colleges`, `cohorts`, `seats` | `role == 'admin'` only |
| **College Dashboard** | `GET /api/college/cohorts`, `POST /api/college/invites` | `colleges`, `cohorts`, `seats` | `role == 'college'` + `college_id == current_user.college_id` |

---

## 6. Core Data Model & Concurrency Guards

### Required Entities
1. `resume_versions`: `id`, `student_id`, `source_type` (`upload` | `scratch`), `extracted_text`, `structured_json`, `pdf_storage_path`, `created_at`.
2. `export_allowances`: `student_id`, `free_exports_remaining` (starts at `1`), `first_resume_id` (locks free repeat exports to this résumé).
3. `orders`: `id`, `student_id`, `amount_inr`, `razorpay_order_id`, `status` (`pending` | `paid` | `failed` | `refunded`).
4. `payment_events`: `id`, `razorpay_event_id` (**UNIQUE**), `order_id`, `payload_hash`, `processed_at`.
5. `slots`: `id`, `interviewer_id`, `start_at_utc`, `end_at_utc`, `status` (`open` | `held` | `booked`).
6. `bookings`: `id`, `slot_id` (**UNIQUE** for active bookings), `student_id`, `order_id` (nullable), `seat_id` (nullable), `status` (`confirmed` | `cancelled` | `completed`).
7. `attempts`: `id`, `booking_id`, `attempt_number` (`1` or `2`), `outcome` (`pending` | `successful` | `unsuccessful` | `interrupted`), `retry_unlocked` (boolean).
8. `feedback`: `id`, `attempt_id`, `interviewer_notes`, `scorecard_json`, `ai_draft_text`, `published_text`, `exercises_json`, `status` (`awaiting_review` | `published`), `published_at`.
9. `colleges`, `cohorts`, `seats`: `college_id`, `cohort_id`, `invite_code`, `claimed_by_student_id`, `status` (`available` | `claimed` | `used`).
10. `consent_records` & `technical_events`: `consent_records` tracks student/interviewer acknowledgment of no-video-recording (and future transcription if `DEC-02` passes); `technical_events` logs `connection_lost`, `mic_muted`, `tab_hidden`, plus optional student context note.

### How We Prevent the 4 Classic Bugs
1. **Duplicate Payment Grants (`REQ-05`):** Store `razorpay_event_id` with a `UNIQUE` constraint in `payment_events`. Inside a single database transaction, insert the event first; if it already exists, return `200 OK` immediately without creating another booking or entitlement.
2. **Double Booking (`REQ-04`):** Wrap slot reservation in a Postgres transaction using `SELECT ... FOR UPDATE` on `slots` (plus a partial `UNIQUE` index on `bookings(slot_id)` where `status = 'confirmed'`). Only one student can win the lock.
3. **Duplicate Free Claims (`REQ-02`):** `export_allowances` has `student_id` as Primary Key. FastAPI decrements `free_exports_remaining` **only after** the PDF is generated and saved to Supabase Storage. If export fails, the transaction rolls back and the allowance stays `1`.
4. **Cross-College Access (`REQ-06`):** Every College API query filters by `college_id = current_user.college_id` in FastAPI **and** enforces Postgres RLS policies on `cohorts` and `seats`.

### AI Drafting Failure Recovery (`REQ-10`)
If Gemini times out, returns an error, or produces malformed output during ATS review or feedback drafting:
* **ATS Review:** Fall back to deterministic rule-based checks (section presence, contact info, keyword overlap) and show a notice: *"AI rewrite suggestions are temporarily unavailable; rule-based checks are shown below."*
* **Feedback Drafting:** Save the interviewer's notes and scorecard safely in Postgres, set `ai_draft_text = NULL`, and let the interviewer write/edit the feedback manually and publish without blocking.

---

## 7. Hosting, Upgrade Path & Estimated Tech Budget

### Prototype (Before Sunday, 13 December 2026) vs. 12-Week Launch
* **Prototype:** Vercel Hobby (Next.js), Render Free/Starter (FastAPI), Supabase Free tier, Razorpay **Test Mode**, Daily Free tier (or mocked room link if video is deferred to Week 3), Gemini API Free/Pay-as-you-go.
* **Production Upgrade Path (50–100 students/month):** Upgrade Render to an always-on instance (avoids 30-second cold starts during live bookings), upgrade Supabase to Pro for automated daily backups and higher storage/auth limits, and switch Razorpay to Live Mode after `DEC-01` and `DEC-03` are signed off.

### Proposed Monthly Technology Cost Estimate (50–100 Students/Month)
*Excludes interviewer labour. Estimates are proposals for budgeting; verify official pricing pages before launch (reference date: November 2026).*

| Service | Plan / Unit Assumption | Est. Monthly Cost (USD) | Est. Monthly Cost (INR @ ~₹84/USD) |
| :--- | :--- | :--- | :--- |
| **Vercel** (Next.js) | Hobby / Pro (1 seat) | \$0 – \$20 | ₹0 – ₹1,680 |
| **Render** (FastAPI) | Starter always-on web service | \$7 | ~₹588 |
| **Supabase** (Auth, Postgres, Storage) | Pro plan (100k MAU, 8 GB DB, backups) | \$25 | ~₹2,100 |
| **Daily** (Proposed Video) | ~100 interviews × 45 min = 4,500 participant-mins × 2 = 9,000 mins (first 10,000 mins/mo free on standard tiers) | \$0 – \$15 | ₹0 – ₹1,260 |
| **Gemini** (Proposed AI Text) | ~200 résumé scans + ~100 feedback drafts (small text tokens) | < \$5 | < ₹420 |
| **Razorpay** | 2% per INR transaction (variable, paid per booking) | Variable | 2% of GMV |
| **Total Fixed Tech Overhead** | *Excludes Razorpay % fee & interviewer pay* | **~\$37 – \$52 / mo** | **~₹3,100 – ₹4,370 / mo** |

