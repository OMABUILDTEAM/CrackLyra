<div align="center">

# CrackLyra

**Web-First Career Preparation & Live Practice Interview Platform**

[![Status](https://img.shields.io/badge/Stage-12--Week%20Build-0f766e?style=flat-square)](#key-milestones)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%20%7C%20Vercel-111827?style=flat-square)](#tech-stack)
[![Backend](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Render-059669?style=flat-square)](#tech-stack)
[![Data](https://img.shields.io/badge/Data-Supabase%20Postgres%20%2B%20Auth-3ecf8e?style=flat-square)](#tech-stack)
[![Payments](https://img.shields.io/badge/Payments-Razorpay%20(INR)-2563eb?style=flat-square)](#tech-stack)

*Helping college students in India go from an ATS-ready résumé to a real, human-evaluated practice interview.*

</div>

> **Note on the name:** CrackLyra is our working name. The final public name is being finalised and will be updated here once it is decided.

---

## What CrackLyra Delivers

CrackLyra launches with a focused cohort of **50–100 students per month** (individual students and college-sponsored cohorts):

1. **Free ATS-Friendly Résumé:** Every student gets **1 free résumé**—upload an existing CV or build from scratch, review honest Readability/Section checks separately from Job Description (JD) Match, apply grounded AI suggestions, and export a readable PDF. *(A failed export never consumes the free allowance.)*
2. **Live Human Practice Interviews (INR & IST):** Students book a 1-on-1 live interview with a human interviewer in **Indian Standard Time (IST)** via **Razorpay** or a **college-sponsored seat** (which bypasses checkout).
3. **Privacy-First & Fair Support:** Video recording is **off** in Release 1. Network or mic hiccups log timestamped technical events with student context—never automatic cheating scores.
4. **Human-Reviewed Feedback & Retry:** Interviewers verify notes (optionally drafted by AI), set the outcome, and publish the report + exercises. Under the working rule, an unsuccessful 1st attempt unlocks **1 included retry**.

---

## Documentation Hub (Start Here)

| # | Document | What It Covers | Primary Audience |
| :-: | :--- | :--- | :--- |
| **1** | **[Product Requirements (PRD)](./docs/cracklyra/01-product-requirements.md)** | Problem statement, free vs. paid model, approved rules (`REQ-01`–`REQ-10`), metrics, and open decisions (`DEC-01`–`DEC-04`) | **All Team Members** |
| **2** | **[Portals & Workflows](./docs/cracklyra/02-portals-and-workflows.md)** | Public pages + all 4 portals (Student, Interviewer, Admin, College), Mermaid flows, and edge-case UI states | **Frontend**, **Product**, **College Ops**, **QA** |
| **3** | **[Technical Architecture](./docs/cracklyra/03-technical-architecture.md)** | System diagram, API-to-DB mapping, concurrency guards, AI fallback, hosting upgrade path, and cost assumptions | **Backend**, **Frontend**, **Architecture Reviewer** |
| **4** | **[Delivery & Testing Plan](./docs/cracklyra/04-delivery-and-testing.md)** | Role ownership, 13 Dec prototype milestone, 12-week roadmap, and 10-case QA test matrix | **QA & Release**, **Engineering**, **Product** |

---

## Repository File Structure

> **Status (14 Dec 2026):** Phase 1 prototype spine (PR #2) and Phase 2 resume intelligence / grounded resume suggestions (PR #3) are merged into `dev`. This work is on `dev` only — it is not in `main` and not in production. The Phase 0 backend foundation is also implemented. See
> [`services/api/README.md`](./services/api/README.md) for local setup, the API
> contract, tests, and CI, and [`docs/adr/`](./docs/adr/) for the architecture
> decisions behind it.

```text
CrackLyra/
├── README.md                                  # Project overview, reading order & folder guide
│
├── docs/
│   └── cracklyra/
│       ├── 01-product-requirements.md         # Rules (REQ-01..REQ-10), scope, metrics & decisions
│       ├── 02-portals-and-workflows.md        # 4-portal matrix, Mermaid flows & edge-case states
│       ├── 03-technical-architecture.md       # System diagram, endpoints, DB entities & guards
│       └── 04-delivery-and-testing.md         # Role owners, 12-week plan & 10-case QA matrix
│
├── apps/
│   └── web/                                   # Next.js (App Router) — Planned host: Vercel
│       ├── app/
│       │   ├── (public)/                      # Landing page, INR pricing, sign-in
│       │   ├── student/                       # Dashboard, résumé builder, ATS, booking, room, billing, feedback
│       │   ├── interviewer/                   # Availability, assigned sessions, room, notes, publish review
│       │   ├── admin/                         # Role management, bookings, payments, interrupted sessions, colleges
│       │   └── college/                       # Cohorts, student invites, sponsored seats, attendance & progress
│       ├── components/                        # Shared UI, device check widget, PDF preview
│       └── lib/                               # API client, Supabase Auth helper, IST date formatter
│
├── services/
│   └── api/                                   # FastAPI backend — Planned host: Render
│       ├── app/
│       │   ├── core/                          # JWT verification, role guards (REQ-01), config
│       │   ├── routers/                       # resumes, bookings, payments, interviews, colleges, admin
│       │   ├── services/                      # ATS scanner, PDF exporter, Razorpay, Daily, Gemini
│       │   └── db/                            # Postgres models & transaction helpers
│       └── tests/                             # Pytest suite mapped 1-to-1 to REQ-01..REQ-10
│
└── supabase/
    └── migrations/                            # SQL schema, RLS policies & concurrency indexes
```

### Where Each Role Works

| Role | Primary Folders | First Deliverable |
| :--- | :--- | :--- |
| **Frontend Engineer** | `apps/web/app/`, `apps/web/components/`, `apps/web/lib/` | Sign-in routing, CV upload UI, ATS review, PDF download |
| **Backend Engineer** | `services/api/app/`, `supabase/migrations/` | Auth JWT guard, private storage upload, basic scan, PDF export |
| **ATS & Metrics Lead** | `docs/cracklyra/` & `services/api/tests/` | Sample CVs (including no-work-experience) & expected findings |
| **QA & Release Lead** | `docs/cracklyra/04-delivery-and-testing.md` & `services/api/tests/` | End-to-end verification of the 10-case Test Matrix |

---

## Tech Stack

```mermaid
flowchart LR
    Web["Next.js (Vercel)"] --> API["FastAPI (Render)"]
    API --> SB["Supabase\nAuth · Postgres (RLS) · Private Storage"]
    API --> RP["Razorpay\nINR Checkout · Webhooks"]
    API --> Daily["Daily (Proposed)\nLive Video · Recording OFF"]
    API --> Gemini["Gemini (Proposed)\nGrounded Edits · Feedback Drafts"]
```

---

## Branch Workflow (Please Follow This)

We use three kinds of branches. Please read this before you start work.

- **`main` is the safe / production branch.** Nobody pushes or merges into `main` except Gandhi, and only from `dev` when `dev` is stable.
- **`dev` is the integration / preview branch.** Daily work lands here first.
- **Feature branches** are where each person does their work. Create your feature branch from `dev`, for example `feat/<short-name>`.

Direct pushes to `dev` and `main` are blocked by rulesets. Always use a pull request.

For every task, do this:

```bash
git checkout dev
git pull
git checkout -b feat/your-feature
```

Then make your changes, commit them, and push your branch:

```bash
git add .
git commit -m "feat: short description of your change"
git push -u origin feat/your-feature
```

Then open a pull request on GitHub with **base branch `dev`** — never into `main`. Gandhi will check the pull request and merge it into `dev`.

---

## Getting Started

### Backend (`services/api`)

These commands are from `services/api/README.md` on `dev`:

```bash
cd services/api
uv sync --all-groups
uv run pytest
```

See [`services/api/README.md`](./services/api/README.md) for the full local setup, API contract, tests and CI details.

### Frontend (`apps/web`)

`apps/web` currently contains the `app/`, `components/` and `lib/` folders. There is no `package.json` in `apps/web` on `dev` yet, so there is no verified frontend install or run command to list here. We will add the exact commands once they are in the repo — please do not guess them.

---

## 20 December 2026 Prototype Target

This is our next prototype target. These items are **not done yet** — they are the checklist to complete by 20 December 2026:

- [ ] UI mockup ready, including a mock jobs list
- [ ] Clicking "join interview" prompts the user to sign up
- [ ] After sign-up, the interview-preparation and resume products are visible
- [ ] Job-details setup defined
- [ ] Better landing page with a waitlist

---

## Roadmap Dates

- **By 14 December 2026:** final name, domains and social handles. The name is not final yet — CrackLyra is our working name, and the final public name will be updated in this README once it is decided.
- **Next:** create the social accounts.
- **1 January 2027:** content and marketing posting starts.
- **March 2027:** release — the exact date is still to be decided.
- **Logo:** to be finalised later.

---

## Key Milestones

| Milestone | Target | What Must Work |
| :--- | :--- | :--- |
| **Prototype** | **Before 13 Dec 2026** | Live sign-in, private CV upload, basic ATS scan, readable PDF export (allowance preserved on failure), Razorpay **Test Mode**, and clearly labeled sample booking/feedback screens. |
| **12-Week Launch** | **Week 12** | All 4 portals live for **50–100 students/month**, concurrent-safe IST slot booking, idempotent Razorpay payments, college cohorts, Daily video room (recording off), and 1+1 retry flow. |
