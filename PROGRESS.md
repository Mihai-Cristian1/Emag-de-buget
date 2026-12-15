# PROGRESS.md — The One Stop Shop

Living status dashboard. Update after every meaningful change. See `SPEC.md` for milestone definitions and DODs.

## Snapshot

- **Last updated:** 2026-12-15
- **Current phase:** M3 complete → ready to start **M4 — Personalized pricing engine and live updates**
- **Overall state:** Vendor shop/listing management with local image uploads; authenticated catalog with search/platform/shop filters; shop and listing detail pages; admin shop management table (edit/hide/delete); auth/roles/approval from M2. Catalog shows vendor base prices only until M4 adds personalized prices.
- **Environment verified:** Node.js `v22.23.4`, npm `10.9.9`, npx available, git configured (`Toastu`). Angular CLI 22.3.1 available locally in `frontend/node_modules` (scaffolded via npx; no global `ng` needed). Docker not installed/needed. npm registry reachable.
- **Versions installed:** Angular 22.3.x / Material 22.3.3 / Vitest 5 via Angular CLI; Express 5.3 / TypeScript 6 / better-sqlite3 / Socket.IO / bcryptjs / jsonwebtoken / zod / multer / Vitest 5 / ESLint 10 backend.
- **Git:** local commits only; remote `origin` is broken/private and must not be pushed/touched. M0 `7205bab`; M1 `d33f45a`; M2 `60fdb41`; M3 local commit contains shops/catalog/media.

## Milestone status

| Milestone | Status | Notes |
|---|---|---|
| M0 — Context bootstrap | ✅ Complete | `AGENTS.md`, `SPEC.md`, `PROGRESS.md`, `MENTAL_MAP.md`, `README.md`; local commit |
| M1 — Foundation and scaffolding | ✅ Complete | Angular 22 shell + backend Express/SQLite/Socket.IO/storage/mail skeleton; health/proxy verified; tests/lint/typecheck/build pass |
| M2 — Auth, roles, vendor approval, admin seed | ✅ Complete | Auth API + JWT/bcryptjs + role/approval middleware + seed admin + heartbeat + email templates; Angular auth pages/guards/interceptor |
| M3 — Shops, catalog, media storage | ✅ Complete | Vendor shop/listing CRUD + logo/cover uploads; catalog filters/detail; admin shops table; storage cleanup; multer validation |
| M4 — Personalized pricing engine + live updates | ⬜ Not started | Next: PricingEngine/luck/pity persistence, price roll scheduler, Socket.IO auth + `price:updated`, price UI/heartbeat client |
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

### M2 checklist (complete)
- [x] Installed `bcryptjs`, `jsonwebtoken`, `zod` (+ `@types/jsonwebtoken`) on backend
- [x] User/Luck repositories; AuthService register/login/me/authenticateToken; zod validation; JWT + bcryptjs
- [x] Auth/role/approval middleware (`createRequireAuth`, `requireRole`, `requireApprovedVendor`); `/api/auth/*`, `/api/engagement/heartbeat`
- [x] `seedAdmin` script (`npm run seed`) idempotent; default admin `admin` / `Admin123!` documented in README/.env.example
- [x] Welcome + vendor_pending email templates written through outbox on registration
- [x] EngagementService heartbeat (visible-tab credit cap 30s, 60-min luck cap, 5-day inactivity reset of luck + all pity)
- [x] Angular AuthService (signals/localStorage/initialize app initializer), auth interceptor, guards, auth-aware toolbar, login/register/pending-approval pages, catalog placeholder
- [x] Tests: backend 8 files / 24 tests pass; frontend 4 files / 14 tests pass; lint/typecheck/build pass both
- [x] `npm run seed` verified locally (created then reported existing admin)
- [x] Local commit (no push)

### M3 checklist (complete)
- [x] Installed/configured `multer` memory storage with MIME/size filter + error mapping
- [x] Shop/Listing repositories + ShopService/ListingService; vendor ownership checks; zod validation for shop/listing/catalog query
- [x] Vendor routes `/api/vendor/shop` (GET/POST/PATCH/logo), `/api/vendor/listings` (GET/POST/PATCH/DELETE/cover)
- [x] Catalog routes `/api/shops`, `/api/shops/:id`, `/api/listings` (search/platform/shopId), `/api/listings/:id` (auth required; base price only, no pricing yet)
- [x] Admin routes `/api/admin/shops` (GET with owner info, PATCH, DELETE) with cascade + image cleanup
- [x] Logo/cover uploads via StorageService, replacement deletes old file, static `/uploads` serving verified
- [x] Angular catalog search/filter page, shop detail, listing detail, shared ListingCard + MoneyPipe, vendor dashboard (shop/listings/logo/cover), admin shops page; routes/guards/toolbar links
- [x] Tests: backend 9 files / 30 tests pass; frontend 5 files / 15 tests pass; lint/typecheck/build pass both
- [x] Local commit (no push)

### M4 checklist (next)
- [ ] PricingEngine (pure, deterministic with RandomSource): formula, margin tiers/luck interpolation, forced pity, computePrice rounding/min 1 cent
- [ ] PricingService: ensureUserPrices, per-user+listing roll persistence/history (last 100), 60s scheduler for connected users, purchase/inactivity resets helper
- [ ] Socket.IO auth handshake + rooms (`user:{id}`, `catalog`) + `price:updated` emission; reject invalid tokens
- [ ] Catalog/shop/listing responses include personalized price breakdown + luckFactor/pityCount; recent price-history endpoint
- [ ] Angular EngagementService visible-tab heartbeat service (15s), RealtimeService Socket.IO client, catalog/listing live price signals, price breakdown/luck/pity UI
- [ ] Backend pricing unit tests (all rules/boundaries/seeded RNG) + socket/API tests; frontend tests; docs update; local commit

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
- Runtime SQLite DB (`backend/data/app.db`), uploads, and mail outbox currently created from local smoke verification and ignored by git; delete them anytime to reset. Local DB already contains the default seeded admin.
- Auth: JWT stored in `localStorage` (`oss_auth_token`) for local demo simplicity; bcrypt cost 10 in dev/prod, cost 4 when `NODE_ENV=test` to keep tests fast.
- Default local admin (from `npm run seed`): username `admin`, email `admin@onestopshop.local`, password `Admin123!` (override with `SEED_ADMIN_*` env vars). Admin management APIs/routes arrive in M6; admin currently lands on `/catalog`.
- Registration email templates implemented: `welcome` (customer) and `vendor_pending` (vendor); order confirmation arrives in M5. Registration awaits mail outbox write (local, deterministic).
- `/api/auth/me` response shape is `{ user, luck: { accumulatedActiveSeconds, luckFactor, lastAccessAt } }`; register/login return `{ token, user }`; heartbeat returns the luck summary object.
- Pending/rejected vendors can authenticate and call `/auth/me`, `/engagement/heartbeat`; vendor API routes enforce `requireApprovedVendor` (403 `VENDOR_NOT_APPROVED`).
- Catalog API response shapes: `GET /api/shops -> {shops}`, `GET /api/shops/:id -> {shop, listings}`, `GET /api/listings -> {listings}` (embeds `shop {id,name,logoUrl}`), `GET /api/listings/:id -> {listing}`; vendor mutations return `{shop}`/`{listing}` (delete 204); admin `/api/admin/shops` returns `{shops}` with `owner`.
- Catalog endpoints currently return `basePriceCents` only (no personalized `price` field yet); frontend shows base price and a note until M4. No Socket.IO events emitted yet (M4/M5/M6). Admin UI currently only `/admin/shops`; account management/dev mailbox arrive M6.
- Image uploads: JPEG/PNG/WebP only (MIME checked in multer + StorageService), max 2 MB, stored in memory during request; invalid type/size/empty returns 400 with `UNSUPPORTED_MEDIA_TYPE`/`FILE_TOO_LARGE`/`FILE_REQUIRED`. Vendor forms input base price in EUR and convert to integer cents client-side before sending (server validates cents > 0).
- Vendor base price/stock edits do not yet recalculate/refresh personalized prices or emit realtime catalog events; M4 scheduler & M6 realtime events will cover updates. Vendor deletion removes cover files; admin shop deletion removes logo + covers.
- Catalog search uses SQLite `instr(lower(title), lower(?))` substring match; listings from inactive shops or inactive listings are hidden from catalog/shop detail/listing detail.

## Decision log

| Date | Decision |
|---|---|
| 2026-12-15 | Stack: Angular + Material dark; Node/TS Express; `better-sqlite3`; Socket.IO; local FS storage via `StorageService`; local mail outbox; no Docker/cloud. |
| 2026-12-15 | Auth: email/password + JWT + bcryptjs; one role per account; admin seed-only; vendor approval required by admin. |
| 2026-12-15 | Pricing: EUR cents, 19% tax, margin -20%..+50%, per user per listing, 60s live refresh, luck via visible-tab heartbeats up to 60 min, pity=10 consecutive unfavorable then forced negative; resets on purchase or 5 days inactivity; 2h cart price lock. |
| 2026-12-15 | Email events: registration (welcome/vendor pending) + order confirmation with keys. Storage: images only (logos/covers, ≤2MB). Admin "DB view" = account management table. |
| 2026-12-15 | README must not list documentation markdown files. No presentation/team-ownership content. |
| 2026-12-15 | M1 implementation: Angular 22.3 + Material 22.3.3 (Vitest via CLI, ESLint via angular-eslint 22), Express 5 + TS 6 NodeNext; local storage adapter and SQLite outbox mailer implemented in foundation; full v1 DB schema included in migration 1. |
| 2026-12-15 | M2 implementation: JWT (7d) + bcryptjs; customer auto-approved, vendor PENDING; `REJECTED`/inactive blocked at login/token auth; zod validation in auth service; trimmed/lowercased email and case-insensitive unique checks; admin seed defaults `admin` / `admin@onestopshop.local` / `Admin123!`; registration emails `welcome`/`vendor_pending`. Frontend auth landing route `/catalog` (pending/rejected vendors → `/pending-approval`). |
| 2026-12-15 | M3 implementation: one shop per vendor; admin shop list includes owner summary; vendor ownership violations return 403; multer memory upload + StorageService MIME/size validation; replacement/deletion best-effort cleans old files; catalog hides inactive shops/listings; search server-side substring; frontend uses MoneyPipe for EUR display and ListingCard component; admin shop UI at `/admin/shops`. |

## Next actions

1. Start M4: implement PricingEngine + PricingService + price history/pruning + scheduler; wire engagement resets into pricing.
2. Add Socket.IO JWT handshake/rooms and `price:updated`; include personalized price breakdown in catalog/shop/listing APIs + price history.
3. Build Angular heartbeat + socket services and listing price/luck/pity UI; add deterministic pricing tests/socket tests; update docs; local commit.
