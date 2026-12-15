# PROGRESS.md — The One Stop Shop

Living status dashboard. Update after every meaningful change. See `SPEC.md` for milestone definitions and DODs.

## Snapshot

- **Last updated:** 2026-12-15
- **Current phase:** **M7 complete — all milestones complete; final QA/docs done**
- **Overall state:** Feature-complete and verified: auth/roles/vendor approval, shops/catalog/media storage, personalized live pricing with luck/pity, cart 2h price locks, atomic mock checkout/orders/keys/confirmation email, live order/stock/catalog/account events, admin account management/approval, admin shop management, vendor orders, demo mailbox UI and API, idempotent demo seed script. All backend/frontend test, lint, typecheck, build, and runtime smoke checks passed.
- **Environment verified:** Node.js `v22.23.4`, npm `10.9.9`, npx available, git configured (`Toastu`). Angular CLI 22.3.1 available locally in `frontend/node_modules` (scaffolded via npx; no global `ng` needed). Docker not installed/needed. npm registry reachable.
- **Versions installed:** Angular 22.3.x / Material 22.3.3 / socket.io-client / Vitest 5 via Angular CLI; Express 5.3 / TypeScript 6 / better-sqlite3 / Socket.IO / bcryptjs / jsonwebtoken / zod / multer / Vitest 5 / ESLint 10 backend (dev `socket.io-client` for realtime tests).
- **Git:** local commits only; remote `origin` is broken/private and must not be pushed/touched. M0 `7205bab`; M1 `d33f45a`; M2 `60fdb41`; M3 `7b33248`; M4 `7b08cfc`; M5 `3927815`; M6 `5bf9ca8`; M7 final local commit contains final QA/docs cleanup.

## Milestone status

| Milestone | Status | Notes |
|---|---|---|
| M0 — Context bootstrap | ✅ Complete | `AGENTS.md`, `SPEC.md`, `PROGRESS.md`, `MENTAL_MAP.md`, `README.md`; local commit |
| M1 — Foundation and scaffolding | ✅ Complete | Angular 22 shell + backend Express/SQLite/Socket.IO/storage/mail skeleton; health/proxy verified; tests/lint/typecheck/build pass |
| M2 — Auth, roles, vendor approval, admin seed | ✅ Complete | Auth API + JWT/bcryptjs + role/approval middleware + seed admin + heartbeat + email templates; Angular auth pages/guards/interceptor |
| M3 — Shops, catalog, media storage | ✅ Complete | Vendor shop/listing CRUD + logo/cover uploads; catalog filters/detail; admin shops table; storage cleanup; multer validation |
| M4 — Personalized pricing engine + live updates | ✅ Complete | PricingEngine/Service/scheduler/history, Socket.IO auth + `price:updated`, price/luck/pity UI, heartbeat/realtime Angular services |
| M5 — Cart, locks, checkout, orders, real-time, email | ✅ Complete | Cart locks/expiry/refresh, atomic checkout/keys/emails, delivery scheduler + socket stock/order events, cart/orders UI |
| M6 — Admin operations, vendor orders, polish | ✅ Complete | Admin users API/UI + protections, vendor orders API/UI, dev mailbox UI, catalog/user realtime events, demo seed script, responsive toolbar/home polish |
| M7 — Final QA, documentation, polish | ✅ Complete | Full sweeps passed; runtime proxy smoke passed; docs finalized; clean demo seed state; final local commit |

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

### M4 checklist (complete)
- [x] `PricingEngine` pure deterministic with injectable `RandomSource`: formula, 19% tax, margin tiers/luck interpolation, forced pity, rounding, min 1 cent, range validation
- [x] `PricingService`: ensureUserPrices, per-user+listing upsert/history (last 100 pruned), 60s connected-user scheduler, 5-day inactivity reset integration, base-price change re-roll
- [x] `EngagementService.resetAfterPurchase` (luck active time + purchased listings' pity) helper ready for M5
- [x] Socket.IO JWT handshake, rooms (`user:{id}`, `catalog`, `admin`, `vendor:{shopId}`), scheduler per connected user, `price:updated` emission, invalid/missing token rejected `UNAUTHORIZED`
- [x] Catalog/shop/listing APIs now return `price` breakdown; `GET /api/listings/:id` returns `{listing, recentRolls}`; `GET /api/listings/:id/price-history` returns `{rolls}`
- [x] Angular `EngagementService` (15s heartbeat while visible) + `RealtimeService` (Socket.IO client, `price:updated$`) started/stopped by auth-aware App effect
- [x] Angular listing cards show live final price/margin; listing detail shows base/tax/margin/final breakdown, luck meter, pity counter, recent rolls; catalog/shop/detail update prices live
- [x] Tests: backend 13 files / 51 tests pass (engine boundaries, service persistence/resets/history, API, scheduler, realtime socket auth/events); frontend 5 files / 15 tests pass; lint/typecheck/build pass both
- [x] Local commit (no push)

### M5 checklist (complete)
- [x] CartRepository + CartService + `/api/cart` routes: GET cart, POST item (snapshot price + 2h lock), PATCH quantity, DELETE item, POST refresh expired lock; multi-shop totals, stock/availability/ownership checks
- [x] OrderService atomic checkout transaction: revalidates locks/active/stock, decrements stock, rolls back fully on any failure, snapshots order items/shop, generates unique `XXXX-XXXX-XXXX-XXXX` mock keys per unit, clears cart, resets user luck + purchased listings' pity
- [x] Order confirmation email (`order_confirmation`) with item breakdown, totals, keys; written to emails table + `.eml` outbox
- [x] OrderScheduler (1s poll, startup sweep in server.ts) transitions due PENDING orders to DELIVERED; `GET /api/orders`, `GET /api/orders/:id`; realtimeBus emits `stock:updated` on checkout and `order:updated` on delivery to user/vendor rooms
- [x] Dev mailbox API `GET /api/dev/mailbox` + `/:id` admin-only (disabled when `ENABLE_DEV_MAILBOX=false`), returns outbox emails
- [x] Angular cart page (lock countdown, expired/refresh, quantity +/- remove, summary, mock checkout), add-to-cart + stock live updates on listing detail, orders history page with pending countdown, order detail page with live status and delivered keys; toolbar Cart/Orders links; realtime service order/stock streams
- [x] Tests: backend 14 files / 59 tests pass (cart/locks/checkout/rollback/email/keys/scheduler/dev mailbox/socket stock+order events); frontend 7 files / 19 tests pass; lint/typecheck/build pass both
- [x] Local commit (no push)

### M6 checklist (complete)
- [x] AdminService + `/api/admin/users`: GET account table with luck summaries (no hashes), PATCH username/email/isActive/approvalStatus (vendor approval only), DELETE non-admin; self-deactivate/self-delete/admin-delete/last-admin protections; uniqueness checks; `user:updated` emitted
- [x] Vendor orders API `GET /api/vendor/orders` with only own-shop items and recalculated own totals; vendor dashboard orders card with live status updates
- [x] Realtime catalog/account events via RealtimeBus/Socket.IO: vendor/admin shop & listing create/update/delete/logo/cover emit `shop:updated`/`listing:updated` to catalog room; admin user edits emit `user:updated` to user + admin rooms; Angular `catalogUpdated$`/`userUpdated$` refresh catalog/shop/listing/pending-approval/admin-account UIs live
- [x] Admin accounts UI `/admin/users` (table + edit/approve/reject/toggle/delete); admin shops existing; dev mailbox UI `/dev-mailbox` with list + HTML/text preview; admin landing `/admin/users`; toolbar admin links; responsive toolbar wrap
- [x] Demo seed script `npm run seed:demo` (idempotent): admin, approved/pending vendors, customer, 2 shops with generated PNG logos, 6 listings with generated PNG covers/stock; credentials documented in README; smoke-verified twice locally
- [x] Tests: backend 16 files / 66 tests pass (admin users/approvals/protections, demo seed idempotency/images/accounts, vendor orders, realtime catalog/user events); frontend 7 files / 19 tests pass; lint/typecheck/build pass both
- [x] Local commit (no push)

### M7 checklist (complete)
- [x] Full backend sweep: typecheck, lint, 16 test files / 66 tests, build all pass
- [x] Full frontend sweep: typecheck, lint, 7 test files / 19 tests, production build all pass (initial bundle ~431 kB raw / ~109 kB transferred, below 500 kB warning)
- [x] Runtime smoke through Angular dev proxy: health OK, demo_customer login, catalog listing, add to cart, checkout PENDING order with key, admin login, account table (5 users), dev mailbox confirmation email; no runtime errors
- [x] Clean runtime state reset then `npm run seed:demo` (fresh admin + 4 demo users + 2 shops + 6 listings + generated images); runtime data ignored by git
- [x] README final accuracy (accounts, commands, config, features/status) without listing documentation files; PROGRESS final; MENTAL_MAP final tree/contracts/events; SPEC decisions log updated
- [x] Final local commit (no push)

## Active bugs

_None known._ Final QA sweep and runtime smoke passed with no errors.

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
- Catalog/shop/listing APIs now include server-computed `price` breakdown (`basePriceCents`, `taxCents`, `marginRate`, `marginCents`, `finalPriceCents`, `luckFactor`, `pityCount`, `rolledAt`). `GET /api/listings/:id` returns `{listing, recentRolls}`; `/listings/:id/price-history` returns `{rolls}`. No `price` fields in vendor listing responses (vendor sets base price only).
- Socket.IO currently emits only `price:updated` (every 60s per connected user via `PricingScheduler`; immediate roll not emitted on connect). Rooms joined: `user:{id}`, `catalog`, `admin`, `vendor:{shopId}`; catalog/stock/order/shop/listing realtime events and client listeners arrive M5/M6.
- Vendor base price edits are picked up on next customer access or next 60s scheduler tick (price row base mismatch triggers re-roll); vendor stock/listing/shop edits do not emit catalog realtime events yet.
- Frontend heartbeat runs every 15s only when tab visible (`document.visibilityState === 'visible'`), started/stopped by `App` effect; socket connects on authenticated session, disconnects on logout. No offline queue; errors are silent for heartbeat.
- Realtime test uses `socket.io-client` dev dependency and configurable internal `priceRefreshMs` option on `createRealtimeServer` (default 60s in production). Scheduler timers are per user with connection refcount; `stopAll` called on server shutdown.
- Image uploads: JPEG/PNG/WebP only (MIME checked in multer + StorageService), max 2 MB, stored in memory during request; invalid type/size/empty returns 400 with `UNSUPPORTED_MEDIA_TYPE`/`FILE_TOO_LARGE`/`FILE_REQUIRED`. Vendor forms input base price in EUR and convert to integer cents client-side before sending (server validates cents > 0).
- Vendor deletion removes cover files; admin shop deletion removes logo + covers. Admin UI currently only `/admin/shops`; account management/dev mailbox arrive M6.
- Catalog search uses SQLite `instr(lower(title), lower(?))` substring match; listings from inactive shops or inactive listings are hidden from catalog/shop detail/listing detail.
- Pricing constants from SPEC: luck weights override base weights table; forced pity uses equal weights for -20%/-10%; price history retained last 100 per user+listing; `resetAfterPurchase` resets user active seconds and purchased listings' pity, wired into checkout (non-purchased listings keep their pity counters).
- Cart API response shape is `{ cart: { items, totals } }` for GET/POST/PATCH/DELETE/refresh; item includes locked breakdown, `lockedAt`, `lockedUntil`, `expired`, `lineTotalCents`, joined listing/shop summary. POST returns 201; DELETE/PATCH/refresh return 200. Ownership violations/missing items return 404 `CART_ITEM_NOT_FOUND`; expired lock at checkout returns 409 `PRICE_LOCK_EXPIRED` (details `{itemIds}`); inactive listing/shop 409 `LISTING_UNAVAILABLE`; insufficient stock 409 `OUT_OF_STOCK`.
- Adding an existing unexpired cart item updates quantity and preserves its lock; adding an existing expired item refreshes snapshot + 2h lock. Quantity PATCH preserves lock (even if expired); refresh endpoint can be called anytime and snapshots `pricingService.getUserPrice` + new 2h lock.
- Orders API returns `{ order }` (checkout 201, detail) / `{ orders }`; orders include item snapshots + keys and timestamps; delivery delay comes from `ORDER_DELIVERY_DELAY_SECONDS` config (default 60s); OrderScheduler polls every 1s and is started in `server.ts` with startup sweep; realtime payloads: `stock:updated {listingId, stock}` to `catalog` room on checkout, `order:updated {orderId, status, deliversAt, deliveredAt}` to user room + affected vendor rooms on delivery.
- Mock keys format `XXXX-XXXX-XXXX-XXXX` using alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (ambiguous chars excluded; matches `[A-Z0-9]`); uniqueness enforced by DB + retry loop.
- Email outbox: registration (welcome/vendor_pending) + checkout confirmation (`order_confirmation` with keys/totals). Dev mailbox API implemented at `/api/dev/mailbox`, admin-only; UI page arrives M6. Vendor orders API/UI and admin users API/UI not implemented yet; catalog real-time events for vendor/admin listing/shop edits not emitted yet.
- Frontend: cart page shows live 1s countdown and disables checkout while expired; listing detail add-to-cart quantity control; orders list/detail subscribe to `order:updated`; catalog/shop/listing update stock from `stock:updated` and reload on `listing:updated`/`shop:updated`; order detail reveals keys when status DELIVERED.
- M6 admin API: `GET /api/admin/users` returns `{users: AdminUserDTO[]}` with `luck` summary; `PATCH /api/admin/users/:id` returns `{user}`; `DELETE` returns 204. Approvals only allowed on VENDOR accounts (400 `INVALID_APPROVAL_CHANGE` otherwise); self-deactivate 409 `SELF_ACTION_NOT_ALLOWED`; last active admin deactivation 409 `LAST_ADMIN_PROTECTED`; admin delete 409 `ADMIN_DELETE_NOT_ALLOWED`; duplicate username/email 409. Vendor orders `GET /api/vendor/orders` returns `{orders}` filtered to own shop items with recalculated subtotal/tax/margin/total.
- M6 realtime: `listing:updated {listingId, deleted?}` and `shop:updated {shopId, deleted?}` to `catalog`; `user:updated {userId, deleted?, approvalStatus?, isActive?, role?}` to target user room + `admin` room. Vendor/admin catalog events trigger client silent reloads; pending vendor page reacts to approval live; admin users table refreshes live.
- Demo seed: `npm run seed:demo` defaults created demo accounts (`pixel_haven` / `quest_market` / `pending_vendor` password `Vendor123!`; `demo_customer` password `Customer123!`) and 2 shops / 6 listings with generated PNG logo/cover files; idempotent by username/email and shop listing title. Local runtime DB has demo data seeded from smoke check (ignored by git).
- Known limitations (acceptable for local demo): no real SMTP transport (local outbox only; optional SMTP adapter not implemented), mock keys/payment only, no order cancellation flow, vendor dashboard sees new orders on refresh (status updates live via `order:updated`), dev mailbox HTML preview rendered via Angular `[innerHTML]` sanitization, no E2E suite, pricing/email/upload constants are hard-coded per SPEC. Frontend bundle warning threshold initial <500kB (currently ~431kB raw; 109kB transferred).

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
| 2026-12-15 | M4 implementation: PricingEngine `rollMargin`/`computePrice`/`roll`; luck interpolation and forced negative pity with equal negative-tier weights; PricingService persists user_prices + pruned price_rolls; ensureUserPrices only active listings in active shops; base price changes re-roll; scheduler per connected user every 60s; `price:updated` socket payload `{listingId, price}`; Angular heartbeat 15s visible, RealtimeService, price breakdown/luck/pity/history UI. |
| 2026-12-15 | M5 implementation: cart 2h lock snapshots from PricingService; checkout transaction via better-sqlite3 with validation inside transaction; resetAfterPurchase called inside checkout transaction (non-transactional helper now); mock key generator; OrderScheduler 1s poll; RealtimeBus decouples services from Socket.IO; dev mailbox API admin-only; Angular cart/orders pages + add-to-cart; stock/order socket streams. |
| 2026-12-15 | M6 implementation: AdminService user management + protections + luck summaries; vendor orders filtered/recomputed totals; RealtimeBus extended listing/shop/user events with socket forwarding; admin accounts UI + dev mailbox UI + vendor orders card; generated PNG demo assets in seedDemo; admin landing `/admin/users`; responsive toolbar. |
| 2026-12-15 | M7 final QA: all checks/sweeps passed; runtime smoke via proxy passed; runtime data reset and re-seeded with `npm run seed:demo`; docs/SPEC DOD updated; final local commit. |

## Next actions

Project complete for the course demo. If continuing later: optionally add real SMTP adapter, E2E tests, or refine pricing constants (update SPEC/PROGRESS/MENTAL_MAP together). Remember: never push to the broken origin; the user handles remote pushing.
