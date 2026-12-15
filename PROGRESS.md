# PROGRESS.md — The One Stop Shop

Living status dashboard. Update after every meaningful change. See `SPEC.md` for milestone definitions and DODs.

## Snapshot

- **Last updated:** 2026-12-15
- **Current phase:** M0 complete → ready to start **M1 — Foundation and scaffolding**
- **Overall state:** Bootstrap documentation complete; no application code yet.
- **Environment verified:** Node.js `v22.23.4`, npm `10.9.9`, npx available, git configured (`Toastu`). No global Angular CLI (`ng`) — use `npx @angular/cli` for scaffolding. Docker is not installed/needed.
- **Git:** local commits only; remote `origin` is broken/private and must not be pushed/touched. M0 local commit created with context docs + existing project docs.

## Milestone status

| Milestone | Status | Notes |
|---|---|---|
| M0 — Context bootstrap | ✅ Complete | `AGENTS.md`, `SPEC.md`, `PROGRESS.md`, `MENTAL_MAP.md`, `README.md`; local commit |
| M1 — Foundation and scaffolding | ⬜ Not started | Next: scaffold `frontend/` Angular + `backend/` Express/TS + SQLite + Socket.IO + storage/mail skeletons |
| M2 — Auth, roles, vendor approval, admin seed | ⬜ Not started | |
| M3 — Shops, catalog, media storage | ⬜ Not started | |
| M4 — Personalized pricing engine + live updates | ⬜ Not started | |
| M5 — Cart, locks, checkout, orders, real-time, email | ⬜ Not started | |
| M6 — Admin operations, vendor orders, polish | ⬜ Not started | |
| M7 — Final QA, documentation, polish | ⬜ Not started | |

### M0 checklist
- [x] AGENTS.md rules, conventions, guardrails, non-goals
- [x] SPEC.md (use cases, pricing spec, data model, API, Socket.IO, milestones/DOD)
- [x] PROGRESS.md living status
- [x] MENTAL_MAP.md target architecture/contracts
- [x] README.md filled without listing documentation files
- [x] Local commit (no push)

### M1 checklist (next)
- [ ] Scaffold Angular frontend (latest CLI, Material dark, routing shell, tests)
- [ ] Scaffold Express/TypeScript backend (strict TS, lint/typecheck/test scripts)
- [ ] SQLite connection + schema migration runner (`better-sqlite3`)
- [ ] Error envelope + `/api/health`
- [ ] Socket.IO bootstrap + auth hook placeholder
- [ ] `StorageService` local adapter skeleton + `/uploads` static serving
- [ ] `MailService` outbox skeleton (`emails` table + `.eml` writer)
- [ ] `.gitignore` + `.env.example` + README actual run commands
- [ ] Smoke tests passing frontend/backend; local commit

## Active bugs

_None._

| ID | Severity | Area | Description | Status |
|---|---|---|---|---|
| — | — | — | — | — |

## Caveats / known limitations

- Pricing distribution/luck/pity constants are hard-coded per `SPEC.md` §6 (`TAX_RATE=0.19`, margin tiers `-20%..+50%`, pity threshold 10, luck max at 60 min active time, 60s refresh, 2h cart lock, 60s delivery delay). They are configurable in one backend config module and must be changed together with SPEC + tests.
- Email is local-only by default: persisted in `emails` table + `.eml` files in `backend/mail-outbox/` (gitignored) and viewable in the admin dev mailbox. Optional SMTP adapter can be configured later via env; not required for offline demo.
- Media storage is local filesystem behind `StorageService` (no MinIO/cloud); acceptable offline demonstration of image storage service.
- One shop per vendor; single order may include items from multiple shops grouped by shop.
- No real payments or real game keys; keys are generated mock codes.
- No OAuth/social login; email/username + password satisfies the course requirement.
- Initial `npm install` requires network access; runtime demo should require none.
- Remaining pricing defaults accepted from plan: pity per user+listing, purchase resets purchased listings' pity and user's luck active time; 5-day inactivity resets user's luck + all pity counters.

## Decision log

| Date | Decision |
|---|---|
| 2026-12-15 | Stack: Angular + Material dark; Node/TS Express; `better-sqlite3`; Socket.IO; local FS storage via `StorageService`; local mail outbox; no Docker/cloud. |
| 2026-12-15 | Auth: email/password + JWT + bcryptjs; one role per account; admin seed-only; vendor approval required by admin. |
| 2026-12-15 | Pricing: EUR cents, 19% tax, margin -20%..+50%, per user per listing, 60s live refresh, luck via visible-tab heartbeats up to 60 min, pity=10 consecutive unfavorable then forced negative; resets on purchase or 5 days inactivity; 2h cart price lock. |
| 2026-12-15 | Email events: registration (welcome/vendor pending) + order confirmation with keys. Storage: images only (logos/covers, ≤2MB). Admin "DB view" = account management table. |
| 2026-12-15 | README must not list documentation markdown files. No presentation/team-ownership content. |

## Next actions

1. Start M1: verify npm registry access; scaffold Angular frontend and Express TS backend.
2. Add `.gitignore`/`.env.example` before any local runtime data or secrets.
3. Implement SQLite schema + health + storage/mail skeletons; run smoke tests; update docs; local commit.
