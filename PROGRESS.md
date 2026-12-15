# PROGRESS.md — The One Stop Shop

Living status dashboard. Update after every meaningful change. See `SPEC.md` for milestone definitions and DODs.

## Snapshot

- **Last updated:** 2026-12-15
- **Current phase:** M1 complete → ready to start **M2 — Authentication, roles, vendor approval, admin seed**
- **Overall state:** Runnable foundation: Angular 22 + Material dark shell calling backend health endpoint; Express 5 + TypeScript + SQLite schema/migrations + Socket.IO bootstrap + local storage/mail services; all checks passing.
- **Environment verified:** Node.js `v22.23.4`, npm `10.9.9`, npx available, git configured (`Toastu`). Angular CLI 22.3.1 available locally in `frontend/node_modules` (scaffolded via npx; no global `ng` needed). Docker not installed/needed. npm registry reachable.
- **Versions installed:** Angular 22.3.x / Material 22.3.3 / Vitest 5 via Angular CLI; Express 5.3 / TypeScript 6 / better-sqlite3 / Socket.IO / Vitest 5 / ESLint 10 backend.
- **Git:** local commits only; remote `origin` is broken/private and must not be pushed/touched. M0 local commit `7205bab` (docs); M1 local commit contains scaffolding.

## Milestone status

| Milestone | Status | Notes |
|---|---|---|
| M0 — Context bootstrap | ✅ Complete | `AGENTS.md`, `SPEC.md`, `PROGRESS.md`, `MENTAL_MAP.md`, `README.md`; local commit |
| M1 — Foundation and scaffolding | ✅ Complete | Angular 22 shell + backend Express/SQLite/Socket.IO/storage/mail skeleton; health/proxy verified; tests/lint/typecheck/build pass |
| M2 — Auth, roles, vendor approval, admin seed | ⬜ Not started | Next: auth routes/services, JWT/bcryptjs, role middleware, seed admin, login/register/pending UI, heartbeat endpoint |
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

### M1 checklist (complete)
- [x] Scaffold Angular 22 frontend (Material dark theme, routing shell, no external font/network calls, Vitest, ESLint)
- [x] Scaffold Express 5/TypeScript backend (strict TS, lint/typecheck/test scripts, tsconfig build)
- [x] SQLite connection + schema migration runner (`better-sqlite3`, full v1 schema from SPEC §7)
- [x] Standard error envelope + `GET /api/health`
- [x] Socket.IO bootstrap (CORS configured; auth/rooms in M4)
- [x] `StorageService` + `LocalStorageAdapter` (MIME/size checks, traversal guard) + `/uploads` static serving
- [x] `MailService` + `OutboxMailService` (`emails` table + `.eml` writer + list/get)
- [x] `.gitignore` + `.env.example` + README actual run commands/config
- [x] Backend 5 test files/11 tests pass; frontend 2 test files/4 tests pass; lint/typecheck/build pass for both
- [x] Verified runtime: backend starts and health returns `{status:"ok",timestamp}`; Angular dev server proxies `/api/health` to backend
- [x] Local commit (no push)

### M2 checklist (next)
- [ ] Install `bcryptjs`, `jsonwebtoken`, `zod` (+ types) on backend
- [ ] Auth repositories/services/routes: register, login, me; JWT + password hashing; input validation (zod)
- [ ] Auth/role/approval middleware; admin seed script; welcome/vendor-pending email templates
- [ ] Engagement service + `POST /api/engagement/heartbeat` (active-time credit cap)
- [ ] Frontend auth service/interceptor/guards, login/register/pending-approval pages, role-aware shell
- [ ] Backend/frontend unit tests; docs update; local commit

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
- Backend uses TypeScript 6 with `module`/`moduleResolution` `NodeNext` (package remains CommonJS; emits `dist/`); Vitest config is `vitest.config.mts`.
- Frontend generated with Angular CLI 22 (Vitest unit-test builder); `index.html` intentionally has no Google Fonts/Material Icons external links to stay offline. System font stack is used; avoid `mat-icon` unless an offline icon solution is added.
- Frontend dev server proxy is configured in `angular.json` via `proxy.conf.json`; backend defaults to `127.0.0.1:3000`, frontend `localhost:4200`.
- Runtime SQLite DB (`backend/data/app.db`), uploads, and mail outbox currently created from local smoke verification and ignored by git; delete them anytime to reset.

## Decision log

| Date | Decision |
|---|---|
| 2026-12-15 | Stack: Angular + Material dark; Node/TS Express; `better-sqlite3`; Socket.IO; local FS storage via `StorageService`; local mail outbox; no Docker/cloud. |
| 2026-12-15 | Auth: email/password + JWT + bcryptjs; one role per account; admin seed-only; vendor approval required by admin. |
| 2026-12-15 | Pricing: EUR cents, 19% tax, margin -20%..+50%, per user per listing, 60s live refresh, luck via visible-tab heartbeats up to 60 min, pity=10 consecutive unfavorable then forced negative; resets on purchase or 5 days inactivity; 2h cart price lock. |
| 2026-12-15 | Email events: registration (welcome/vendor pending) + order confirmation with keys. Storage: images only (logos/covers, ≤2MB). Admin "DB view" = account management table. |
| 2026-12-15 | README must not list documentation markdown files. No presentation/team-ownership content. |
| 2026-12-15 | M1 implementation: Angular 22.3 + Material 22.3.3 (Vitest via CLI, ESLint via angular-eslint 22), Express 5 + TS 6 NodeNext; local storage adapter and SQLite outbox mailer implemented in foundation; full v1 DB schema included in migration 1. |

## Next actions

1. Start M2: install `bcryptjs`, `jsonwebtoken`, `zod`; implement auth service/routes/middleware + admin seed + heartbeat.
2. Build Angular auth core (service/interceptor/guards) and login/register/pending-approval pages.
3. Add unit tests for auth/roles/heartbeat/seed; update docs; local commit.
