# SPEC.md — The One Stop Shop

Concrete specification for **The One Stop Shop**, a local-first game-key store with a personalized gacha-style pricing mechanic. This document is the authoritative behavior reference for implementation and milestones.

Related documents: `AGENTS.md` (conventions), `PROGRESS.md` (status), `MENTAL_MAP.md` (architecture/contracts). `REQUIREMENTS.md` and `DOCS-GENERAL.md` are read-only inputs.

---

## 1. Product summary

Customers browse game-key listings from multiple vendor shops, see a **personalized live price** for each listing, add items from multiple shops to a cart with **2-hour locked prices**, check out with mock payment, receive mock keys and a confirmation email, and track order status in real time. Vendors manage a shop, listings, stock, and images after admin approval. Admins manage users, approve vendors, and manage shops.

The core novelty is pricing:

```text
final price = base price + tax + randomized profit margin
```

The margin is a gacha-like roll from **-20% to +50%** of the base price. Time actively spent in the app raises the user's luck (shifting rolls toward lower/negative margins); a pity system forces a negative margin after enough unfavorable rolls. Prices are calculated **per user, per product** and refresh automatically over time.

## 2. Constraints and fixed decisions

- Local demo; no Docker, no cloud/BaaS, no external runtime services (SQLite file, local filesystem storage, local email outbox).
- Angular frontend + Angular Material dark theme; Node.js + TypeScript + Express backend; SQLite via `better-sqlite3`; Socket.IO for real-time.
- English UI, EUR currency, integer cents internally.
- Email/password authentication only (satisfies the course auth requirement); no OAuth.
- One role per account: `CUSTOMER`, `VENDOR`, `ADMIN`. Admins are created only by seed script. Vendors register as `PENDING` and need admin approval.
- Payments are mocked. Keys are generated mock codes, not real game keys.
- Images only: listing covers and shop logos, stored locally by a `StorageService` abstraction.
- Unit tests are required for core logic; no E2E suite required.
- Presentation slides, team task ownership, and demo scripts are out of scope.

---

## 3. Actors and permissions

| Actor | Description | Key capabilities |
|---|---|---|
| Visitor | Not logged in | View landing page, register as customer/vendor, log in |
| Customer | Active account with role `CUSTOMER` | Browse shops/listings, search/filter, view personalized price breakdown/luck, manage cart with price locks, mocked checkout, view order history/pending timer, receive real-time updates, receive emails |
| Vendor (pending) | Role `VENDOR`, `approvalStatus = PENDING` | Can log in but only sees a pending-approval screen; cannot access vendor management APIs |
| Vendor (approved) | Role `VENDOR`, `approvalStatus = APPROVED` | Create/edit own shop and logo, manage own listings/covers/stock/base prices, view orders containing own items |
| Admin | Role `ADMIN`, seeded | View/edit/delete user accounts (account management table), approve/reject vendors, view/edit/delete shops, view dev mailbox, receive real-time updates |

Route/API access rules:

- Public: `/api/auth/register`, `/api/auth/login`, static uploaded images, generic health check.
- Authenticated customer/vendor/admin: catalog, cart, orders (own), engagement heartbeat, profile.
- Approved vendor only: `/api/vendor/*`.
- Admin only: `/api/admin/*`, `/api/dev/mailbox`.
- Object ownership: customers only see/modify their own cart and orders; vendors only modify their own shop/listings; admins can modify any shop/account as specified.

---

## 4. Use cases (formal, 14 total — meets minimum 3 per team member)

### UC-01 — Register account
- **Actors:** Visitor; Customer/Vendor (participants)
- **Preconditions:** None.
- **Main flow:** Visitor submits username, email, password, and desired role (`CUSTOMER` or `VENDOR`). Backend validates uniqueness and input, hashes password with `bcryptjs`, creates account (`CUSTOMER` approved automatically; `VENDOR` pending admin approval), creates/initializes luck state, writes a registration email to the outbox, returns a session token.
- **Postconditions:** Account persisted in SQLite; email visible in dev mailbox; vendor sees pending-approval UI until approved.

### UC-02 — Log in / log out
- **Actors:** Visitor/any registered user.
- **Preconditions:** Account exists.
- **Main flow:** User logs in with email or username + password; backend verifies hash, returns JWT + user profile; app routes based on role/approval status. Logout clears client token and disconnects socket.
- **Postconditions:** Authenticated session; `lastAccessAt` updated.

### UC-03 — Admin approves or rejects vendor
- **Actors:** Admin, Vendor (pending).
- **Preconditions:** Admin logged in; vendor account pending.
- **Main flow:** Admin opens account table, sets vendor `approvalStatus` to `APPROVED` or `REJECTED` (or reactivates). Status change is persisted and reflected on the vendor's next API/socket update.
- **Postconditions:** Approved vendor can access vendor features; rejected/pending vendor remains blocked from vendor APIs.

### UC-04 — Browse and search catalog
- **Actors:** Customer (any authenticated user).
- **Preconditions:** Logged in.
- **Main flow:** Customer views shops and a catalog of active listings with live personalized prices; searches by title and filters by platform/shop. Selecting a listing opens its detail view with description, stock, shop, price breakdown, luck/pity state.
- **Postconditions:** Personalized price rows exist for visible listings.

### UC-05 — View personalized price, luck, and pity
- **Actors:** Customer.
- **Preconditions:** Logged in.
- **Main flow:** Customer views a listing; UI shows base price, tax (19%), margin rate/amount, final price, luck meter/factor, active-time accumulation, pity counter, and recent roll history. Prices refresh every 60 seconds while connected and update live via Socket.IO.
- **Postconditions:** Server-authoritative price persisted; client never computes or submits price values.

### UC-06 — Manage shop and listings (vendor)
- **Actors:** Approved Vendor.
- **Preconditions:** Vendor approved; logged in.
- **Main flow:** Vendor creates/edits own shop (name, description, logo), creates/edits/deletes listings (title, platform, description, base price EUR, stock, cover image), toggles active status. Changes emit real-time catalog updates.
- **Postconditions:** Shop/listings persisted; catalog reflects changes for customers.

### UC-07 — Upload and retrieve images
- **Actors:** Approved Vendor, Admin (shop/listing media), Customer (viewer).
- **Preconditions:** Authenticated uploader with ownership/role.
- **Main flow:** Uploader submits JPEG/PNG/WebP image (max 2 MB) for a shop logo or listing cover. `StorageService` stores it under local `uploads/` with a generated safe filename and returns a URL. Old file is removed on replace/delete. Frontend previews and displays via the returned URL.
- **Postconditions:** Image retrievable offline from local static route; invalid type/size rejected.

### UC-08 — Manage cart with price locks
- **Actors:** Customer.
- **Preconditions:** Logged in; listing active and in stock.
- **Main flow:** Customer adds listing and quantity to cart. Backend snapshots the current personalized final price/breakdown into the cart item and sets `lockedUntil = now + 2 hours`. Cart can contain items from multiple shops and shows a countdown per item. Quantity updates/deletes allowed while respecting stock. After expiry, checkout rejects the lock; customer can refresh the item to the current price and obtain a new 2-hour lock.
- **Postconditions:** Cart items persisted with locked prices; expired locks clearly indicated.

### UC-09 — Mock checkout and order confirmation
- **Actors:** Customer.
- **Preconditions:** Non-empty cart, all locks valid, stock sufficient.
- **Main flow:** Customer presses checkout (mock payment). Backend starts a SQLite transaction: revalidates locks/stock/active listings, decrements stock, creates order (`PENDING`, `deliversAt = paidAt + configured delay`), snapshots order items, generates unique mock keys, clears cart, resets user luck active time and purchased listings' pity, writes order-confirmation email (with total/breakdown and keys) to outbox. Schedules delivery transition to `DELIVERED` and emits real-time order update.
- **Postconditions:** Order persisted and visible in history; keys/email generated; failure rolls back atomically with clear error (`PRICE_LOCK_EXPIRED`, `OUT_OF_STOCK`, etc.).

### UC-10 — Track pending order in real time
- **Actors:** Customer.
- **Preconditions:** Customer has a `PENDING` order.
- **Main flow:** Order detail/history shows pending status and countdown to `deliversAt`. Server transitions order to `DELIVERED` when due (timer + periodic sweep) and emits `order:updated`; UI updates without refresh; keys become visible as delivered.
- **Postconditions:** Order status consistent between DB and all connected clients.

### UC-11 — View order history
- **Actors:** Customer.
- **Preconditions:** Logged in.
- **Main flow:** Customer views list of own orders (pending and delivered) with totals, timestamps, status, and item/keys detail.
- **Postconditions:** Only own orders accessible.

### UC-12 — Manage user accounts (admin account table)
- **Actors:** Admin.
- **Preconditions:** Admin logged in.
- **Main flow:** Admin views a table of all accounts (username, email, role, approval status, active flag, created/last access), edits username/email/active status/approval status (approve/reject vendor), and deletes non-admin accounts (or deactivates; deleting admin blocked). This table is the "accounts database view".
- **Postconditions:** Changes persisted and enforced by auth middleware; disabled/deleted users cannot authenticate.

### UC-13 — Manage shops (admin)
- **Actors:** Admin.
- **Preconditions:** Admin logged in.
- **Main flow:** Admin lists all shops, edits shop details/active status, or deletes shops (with confirmation; listings removed/inactivated accordingly).
- **Postconditions:** Catalog updates in real time; related data handled consistently.

### UC-14 — Receive real-time synchronization events
- **Actors:** All authenticated users.
- **Preconditions:** Socket.IO connection authenticated with JWT.
- **Main flow:** Server emits events for personalized price updates (user room), stock updates (catalog), order updates (user/vendor rooms), and shop/listing changes from vendor/admin edits (catalog room). Clients update stores/UI without page refresh; reconnect re-syncs via HTTP fetch.
- **Postconditions:** Real-time state synchronized; reconnection recovery works.

---

## 5. Requirement traceability (course key features)

| Course key feature | Implementation |
|---|---|
| Social login (one of Google/Facebook/email-username & password) | Email/username + password auth with JWT and hashed passwords (UC-01, UC-02) |
| Store/retrieve database elements | SQLite via `better-sqlite3`; all domain entities persisted (UC-01, UC-04–UC-13) |
| Real-time data synchronization | Socket.IO events for prices, stock, orders, vendor/admin edits (UC-05, UC-06, UC-10, UC-14) |
| Storage service for images | `StorageService` abstraction with local filesystem adapter for covers/logos; upload/retrieve/delete (UC-07) |
| Send email on event | `MailService` outbox adapter on registration and order checkout; `.eml` files + admin dev mailbox (UC-01, UC-09) |

---

## 6. Pricing specification (authoritative)

All constants live in `backend/src/config/pricing.ts` and are documented here. Prices are integer cents in EUR.

### 6.1 Constants

| Constant | Value | Notes |
|---|---|---|
| `TAX_RATE` | `0.19` | Static hard-coded 19% tax |
| `MARGIN_MIN` | `-0.20` | -20% of base price |
| `MARGIN_MAX` | `0.50` | +50% of base price |
| `PRICE_REFRESH_MS` | `60_000` | Price roll interval while user has active socket |
| `LUCK_MAX_SECONDS` | `3_600` | 60 minutes of active time to reach luck 1.0 |
| `HEARTBEAT_INTERVAL_MS` | `15_000` | Client heartbeat while tab is visible |
| `HEARTBEAT_MAX_CREDIT_SECONDS` | `30` | Max active-time credit per heartbeat |
| `PITY_THRESHOLD` | `10` | Consecutive unfavorable rolls before forced negative margin |
| `PITY_INACTIVITY_DAYS` | `5` | Inactivity window that resets luck and pity |
| `PRICE_LOCK_MS` | `7_200_000` | 2-hour cart price lock |
| `ORDER_DELIVERY_DELAY_SECONDS` | `60` | Demo pending-order countdown (configurable env) |

### 6.2 Formula

For base price `B` (cents), margin rate `m`:

```text
taxCents    = round(B * 0.19)
marginCents = round(B * m)
finalCents  = max(1, round(B + taxCents + marginCents))
```

Margin rate `m` is one of the discrete tiers: `-0.20, -0.10, 0.00, +0.10, +0.20, +0.35, +0.50`.

Example (B = €50.00 = 5000 cents):
- `m = +0.20`: tax 950, margin 1000, final 6950 cents = **€69.50**.
- `m = -0.20`: tax 950, margin -1000, final 4950 cents = **€49.50**.

### 6.3 Luck

- Active time accumulates from authenticated heartbeats while the tab is visible. Each accepted heartbeat adds `min(elapsedSinceLastHeartbeat, 30s)` to `user_luck.accumulated_active_seconds` (only if positive; `last_access_at` is always updated). Time while tab hidden/disconnected does not count.
- `luckFactor = min(1, accumulated_active_seconds / 3600)`.
- Luck ends at 1.0 after 60 minutes of active time in the current luck window.

### 6.4 Margin distribution and luck interpolation

| Margin tier | Base weight (luck=0) | Lucky weight (luck=1) |
|---|---:|---:|
| `-0.20` | 1 | 15 |
| `-0.10` | 4 | 20 |
| `0.00` | 10 | 20 |
| `+0.10` | 25 | 20 |
| `+0.20` | 30 | 12 |
| `+0.35` | 20 | 8 |
| `+0.50` | 10 | 5 |
| **Sum** | **100** | **100** |

Effective weight for tier `i`: `w_i = base_i + luckFactor * (lucky_i - base_i)`. A tier is selected with probability `w_i / 100` using an injected `RandomSource` (uniform [0,1)). Favorable outcome means `margin <= 0` (both `-0.20`, `-0.10`, and `0.00`).

### 6.5 Pity

- Pity is tracked **per user, per listing** (`user_prices.pity_count`).
- Before each roll, lazily check inactivity: if `now - user_luck.last_access_at > 5 days`, reset the user's `accumulated_active_seconds` to 0 and all of that user's `pity_count` values to 0.
- If `pity_count >= 10`: the roll is forced to a negative tier (`-0.20` with weight 1, `-0.10` with weight 1); reset `pity_count = 0`.
- Otherwise roll using the luck-adjusted distribution:
  - favorable (`m <= 0`): set `pity_count = 0`;
  - unfavorable (`m > 0`): increment `pity_count` by 1.
- On successful checkout, reset `pity_count = 0` for each purchased listing (user+listing) and reset the user's `accumulated_active_seconds = 0` (luck resets after a purchase).
- The 5-day inactivity reset resets all pity counters for the user.

### 6.6 Price lifecycle and refresh

- On login, ensure a `user_prices` row and initial roll exist for every active listing for that user (lazy on first catalog/pricing access is also acceptable as long as behavior is identical).
- While a user has at least one authenticated Socket.IO connection, the server rolls all active listings for that user every 60 seconds, persists results to `user_prices` (+ append `price_rolls` history), and emits `price:updated` to that user's room.
- When a vendor creates/updates an active listing (base price, stock, active flag), affected personalized prices are recalculated on the next access/tick and broadcast as catalog updates.
- Each roll uses current luck/pity; every price displayed has a breakdown: base price, tax, margin rate/amount, final price, luckFactor, pity state, rolledAt.

### 6.7 Cart price locks

- Adding to cart locks the current server price/breakdown for that user+listing with `lockedUntil = now + 2h`.
- Stock check: quantity must be >= 1 and <= listing stock.
- Locked price is immune to live price ticks and vendor base-price changes until expiry.
- Checkout validates every cart item lock (`lockedUntil > now`), listing active, and stock >= quantity. Any failure rejects the entire checkout with `409` and no DB changes.
- Expired item: UI shows expired state and requires refresh; `POST /api/cart/items/:id/refresh` snapshots the current personalized price with a new 2-hour lock.
- One cart per user; unique `(user_id, listing_id)`; cart supports listings from multiple shops.

---

## 7. Data model (SQLite)

All timestamps are ISO-8601 UTC strings. Booleans are SQLite integers (0/1). Money is integer cents. Foreign keys enabled (`PRAGMA foreign_keys = ON`), WAL mode.

### 7.1 `users`
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| username | TEXT | UNIQUE NOT NULL, trimmed, 3–30 chars |
| email | TEXT | UNIQUE NOT NULL, lowercased |
| password_hash | TEXT | NOT NULL |
| role | TEXT | NOT NULL CHECK in (`CUSTOMER`,`VENDOR`,`ADMIN`) |
| approval_status | TEXT | NOT NULL CHECK in (`PENDING`,`APPROVED`,`REJECTED`); customers/admins = `APPROVED` |
| is_active | INTEGER | NOT NULL DEFAULT 1 |
| created_at | TEXT | NOT NULL |
| updated_at | TEXT | NOT NULL |

### 7.2 `user_luck`
| Column | Type | Constraints |
|---|---|---|
| user_id | INTEGER PK | FK users(id) ON DELETE CASCADE |
| accumulated_active_seconds | INTEGER | NOT NULL DEFAULT 0 |
| last_heartbeat_at | TEXT | NULL |
| last_access_at | TEXT | NOT NULL |
| updated_at | TEXT | NOT NULL |

### 7.3 `shops`
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| owner_id | INTEGER | UNIQUE NOT NULL FK users(id) ON DELETE CASCADE (one shop per vendor) |
| name | TEXT | NOT NULL |
| description | TEXT | NOT NULL DEFAULT '' |
| logo_url | TEXT | NULL |
| is_active | INTEGER | NOT NULL DEFAULT 1 |
| created_at / updated_at | TEXT | NOT NULL |

### 7.4 `listings`
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| shop_id | INTEGER | NOT NULL FK shops(id) ON DELETE CASCADE |
| title | TEXT | NOT NULL |
| platform | TEXT | NOT NULL CHECK in (`STEAM`,`EPIC`,`GOG`,`PLAYSTATION`,`XBOX`,`NINTENDO`,`OTHER`) |
| description | TEXT | NOT NULL DEFAULT '' |
| base_price_cents | INTEGER | NOT NULL CHECK > 0 |
| stock | INTEGER | NOT NULL DEFAULT 0 CHECK >= 0 |
| cover_image_url | TEXT | NULL |
| is_active | INTEGER | NOT NULL DEFAULT 1 |
| created_at / updated_at | TEXT | NOT NULL |

### 7.5 `user_prices`
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| user_id | INTEGER | NOT NULL FK users(id) ON DELETE CASCADE |
| listing_id | INTEGER | NOT NULL FK listings(id) ON DELETE CASCADE |
| base_price_cents | INTEGER | NOT NULL (snapshot used for this roll) |
| tax_cents | INTEGER | NOT NULL |
| margin_rate | REAL | NOT NULL CHECK between -0.20 and 0.50 |
| margin_cents | INTEGER | NOT NULL |
| final_price_cents | INTEGER | NOT NULL CHECK >= 1 |
| luck_factor | REAL | NOT NULL |
| pity_count | INTEGER | NOT NULL DEFAULT 0 |
| rolled_at | TEXT | NOT NULL |
| UNIQUE(user_id, listing_id) | | |

### 7.6 `price_rolls` (history/audit)
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| user_id / listing_id | INTEGER | NOT NULL FKs, cascade delete |
| base_price_cents, tax_cents, margin_cents, final_price_cents | INTEGER | NOT NULL |
| margin_rate, luck_factor | REAL | NOT NULL |
| pity_before, pity_after | INTEGER | NOT NULL |
| forced_pity | INTEGER | NOT NULL DEFAULT 0 |
| created_at | TEXT | NOT NULL |

Keep last 100 rolls per user+listing (prune older on insert) to bound DB size.

### 7.7 `cart_items`
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| user_id | INTEGER | NOT NULL FK users(id) ON DELETE CASCADE |
| listing_id | INTEGER | NOT NULL FK listings(id) ON DELETE CASCADE |
| quantity | INTEGER | NOT NULL CHECK >= 1 |
| base_price_cents, tax_cents, margin_cents, final_price_cents | INTEGER | NOT NULL (per unit snapshot) |
| margin_rate | REAL | NOT NULL |
| locked_at, locked_until | TEXT | NOT NULL |
| UNIQUE(user_id, listing_id) | | |

### 7.8 `orders`
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| user_id | INTEGER | NOT NULL FK users(id) ON DELETE CASCADE |
| status | TEXT | NOT NULL CHECK in (`PENDING`,`DELIVERED`,`CANCELLED`) |
| subtotal_cents | INTEGER | NOT NULL (sum base prices) |
| tax_cents | INTEGER | NOT NULL |
| margin_cents | INTEGER | NOT NULL (can be negative) |
| total_cents | INTEGER | NOT NULL |
| created_at, paid_at | TEXT | NOT NULL |
| delivers_at | TEXT | NOT NULL |
| delivered_at | TEXT | NULL |

### 7.9 `order_items`
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| order_id | INTEGER | NOT NULL FK orders(id) ON DELETE CASCADE |
| listing_id | INTEGER | NULL FK listings(id) ON DELETE SET NULL |
| shop_id / shop_name | INTEGER / TEXT | shop snapshot for per-shop breakdown |
| title_snapshot, platform_snapshot | TEXT | NOT NULL |
| quantity | INTEGER | NOT NULL |
| base_price_cents, tax_cents, margin_rate, margin_cents, final_price_cents | | per-unit snapshots; totals computed with quantity |
| item_total_cents | INTEGER | NOT NULL (final price * quantity) |

### 7.10 `order_item_keys`
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| order_item_id | INTEGER | NOT NULL FK order_items(id) ON DELETE CASCADE |
| key_code | TEXT | UNIQUE NOT NULL (mock format `XXXX-XXXX-XXXX-XXXX`, uppercase alphanumeric) |
| created_at | TEXT | NOT NULL |

### 7.11 `emails` (local outbox)
| Column | Type | Constraints |
|---|---|---|
| id | INTEGER PK AUTOINCREMENT | |
| to_email | TEXT | NOT NULL |
| subject | TEXT | NOT NULL |
| body_text | TEXT | NOT NULL |
| body_html | TEXT | NOT NULL |
| template | TEXT | NOT NULL (e.g. `welcome`, `order_confirmation`) |
| status | TEXT | NOT NULL DEFAULT `QUEUED` (QUEUED/SENT/FAILED) |
| created_at | TEXT | NOT NULL |

Also write each email as a `.eml` file in `backend/mail-outbox/` (gitignored). Optional SMTP adapter (env-configured) may send via Nodemailer and mark `SENT`; default local outbox marks `SENT` when written.

---

## 8. API specification

Base URL: `/api`. Authenticated requests use `Authorization: Bearer <jwt>`. Error envelope as defined in `AGENTS.md`. JWT payload: `{ sub: userId, role, exp }`; expiry 7 days (local demo); secret from `JWT_SECRET` env with local dev fallback documented in `.env.example`.

### 8.1 Auth & profile
| Method | Path | Auth | Body / Notes |
|---|---|---|---|
| POST | `/auth/register` | Public | `{username, email, password, role: "CUSTOMER"\|"VENDOR"}` → `201 {token, user}`; writes `welcome` (customer) / `vendor_pending` email |
| POST | `/auth/login` | Public | `{identifier, password}` (email or username) → `{token, user}`; updates `last_access_at`; rejects inactive/rejected accounts (`403`) |
| GET | `/auth/me` | Any authenticated | Returns current user + `luck` summary |
| POST | `/engagement/heartbeat` | Authenticated | Updates active time using capped elapsed time; returns `{accumulatedActiveSeconds, luckFactor, lastAccessAt}` |

### 8.2 Catalog & pricing (authenticated)
| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/shops` | Auth | Active shops list |
| GET | `/shops/:id` | Auth | Active shop + its active listings with personalized prices |
| GET | `/listings?search=&platform=&shopId=` | Auth | Active listings with shop info + current personalized price summary; ensures price rows exist |
| GET | `/listings/:id` | Auth | Listing detail + current price breakdown + luckFactor + pityCount + recent rolls (last 10) |
| GET | `/listings/:id/price-history` | Auth | Recent price rolls for current user/listing |

### 8.3 Vendor (role `VENDOR` + `APPROVED`)
| Method | Path | Notes |
|---|---|---|
| GET | `/vendor/shop` | Own shop or `null` |
| POST | `/vendor/shop` | Create own shop `{name, description}` (one per vendor) |
| PATCH | `/vendor/shop` | Update own shop `{name?, description?, isActive?}` |
| POST | `/vendor/shop/logo` | `multipart/form-data` field `file` (JPEG/PNG/WebP ≤ 2 MB); stores and updates `logoUrl` |
| GET | `/vendor/listings` | Own listings |
| POST | `/vendor/listings` | `{title, platform, description, basePriceCents, stock, isActive?}` |
| PATCH | `/vendor/listings/:id` | Update owned listing fields |
| DELETE | `/vendor/listings/:id` | Delete owned listing (blocked if referenced? cascades/deactivates; cart items removed via FK) |
| POST | `/vendor/listings/:id/cover` | Upload listing cover image |
| GET | `/vendor/orders` | Orders containing own shop items (with per-shop item subset) |

### 8.4 Cart & orders (customer/authenticated, own data)
| Method | Path | Notes |
|---|---|---|
| GET | `/cart` | Cart items with listing/shop info, locked breakdown, `lockedUntil`, expired flag, total |
| POST | `/cart/items` | `{listingId, quantity}` → creates item with current price snapshot + 2h lock; if exists updates quantity (keeps existing lock if unexpired; refreshes price if expired) |
| PATCH | `/cart/items/:id` | `{quantity}`; validates stock; preserves lock |
| DELETE | `/cart/items/:id` | Remove item |
| POST | `/cart/items/:id/refresh` | Re-snapshot current personalized price + new 2h lock |
| POST | `/orders/checkout` | Mock payment; atomic transaction; returns created order with items/keys; `409` on expired lock/out of stock/inactive listing; sends confirmation email; schedules delivery |
| GET | `/orders` | Own order history (newest first) with items/keys |
| GET | `/orders/:id` | Own order detail |

### 8.5 Admin (role `ADMIN`)
| Method | Path | Notes |
|---|---|---|
| GET | `/admin/users` | Account management table: all users with luck/approval summary (no password hashes) |
| PATCH | `/admin/users/:id` | Edit `{username?, email?, isActive?, approvalStatus?}`; cannot deactivate/demote/delete self or remove last admin; only VENDOR approval status changeable |
| DELETE | `/admin/users/:id` | Delete non-admin user (cascades shop/listings/cart/orders via FK); block deleting self/admin |
| GET | `/admin/shops` | All shops incl. inactive |
| PATCH | `/admin/shops/:id` | Edit shop `{name?, description?, isActive?}` |
| DELETE | `/admin/shops/:id` | Delete shop (cascades listings/cart items/price rows) |
| GET | `/dev/mailbox` | Dev mailbox list (admin only; enabled when `ENABLE_DEV_MAILBOX` not `false`) |
| GET | `/dev/mailbox/:id` | Single email detail (admin only) |

### 8.6 Static
- `GET /api/health` → `{status:"ok", timestamp}` (public).
- `GET /uploads/*` → static uploaded images (served from `backend/uploads/` with safe path handling).
- Upload validation: MIME/image extension allowlist (`image/jpeg`, `image/png`, `image/webp`), max 2 MB, randomized filename, reject path traversal.

### 8.7 Socket.IO contract

Handshake: `auth: { token: "<jwt>" }`; invalid token rejected. On connect, server joins:
- `user:{userId}` (every authenticated socket),
- `catalog` (every authenticated socket),
- `vendor:{shopId}` if approved vendor with a shop,
- `admin` if admin.

Server → client events:

| Event | Payload | Recipients |
|---|---|---|
| `price:updated` | `{listingId, price: {basePriceCents, taxCents, marginRate, marginCents, finalPriceCents, luckFactor, pityCount, rolledAt}}` | `user:{userId}` |
| `stock:updated` | `{listingId, stock}` | `catalog` |
| `listing:updated` | `{listingId}` / `{listingId, deleted:true}` | `catalog` |
| `shop:updated` | `{shopId}` / `{shopId, deleted:true}` | `catalog` |
| `order:updated` | `{orderId, status, deliversAt, deliveredAt}` | `user:{userId}`, `vendor:{shopId}` for affected shops |
| `user:updated` | `{userId, approvalStatus?, isActive?, role?}` | `user:{userId}` (and `admin` on account changes) |

Clients re-fetch authoritative data on events/reconnect. Event names/payload types must be mirrored in Angular shared models.

---

## 9. Frontend routes and UX

All pages use Angular Material dark theme, responsive layout, clear loading/empty/error states. Auth token stored in `localStorage` for local demo simplicity; HTTP interceptor attaches it; route guards redirect appropriately.

| Route | Guard | Purpose |
|---|---|---|
| `/login` | Public (redirect if logged in) | Login form (identifier + password), demo hints |
| `/register` | Public | Registration form with role choice Customer/Vendor + validation |
| `/pending-approval` | Auth + pending vendor | Explains vendor account awaiting admin approval |
| `/catalog` | Auth | Shops navigation, search/filter, listing cards with live personalized prices |
| `/shops/:id` | Auth | Shop detail + listings |
| `/listings/:id` | Auth | Listing detail: price breakdown, luck/pity meter, recent rolls, add-to-cart; live price updates |
| `/cart` | Auth | Cross-shop cart, lock countdown, refresh expired locks, quantities, totals, checkout button |
| `/orders` | Auth | Own order history with status/timer; live updates |
| `/orders/:id` | Auth | Order detail: status countdown, items, per-shop breakdown, delivered mock keys |
| `/vendor` | Approved vendor | Vendor dashboard: shop form/logo, listings table/form with cover upload, vendor orders |
| `/admin/users` | Admin | Account management table, approve/reject vendors, edit/delete users |
| `/admin/shops` | Admin | Manage shops |
| `/dev-mailbox` | Admin (dev) | View outbox emails (list + rendered HTML/text) |

Engagement heartbeat service runs client-side every 15s only when `document.visibilityState === 'visible'` and user authenticated; stops/disconnects cleanly on logout. Socket service connects after login, joins rooms automatically via server, reconnects, and triggers data resync on reconnect.

---

## 10. Security and validation

- Passwords hashed with `bcryptjs` (cost 10); never returned by any API.
- JWT auth for HTTP and Socket.IO handshake; role/approval middleware on every protected route.
- Input validation on all mutation endpoints: email format, username/password lengths (password >= 8), quantity/stock bounds, base price > 0, platform enum, trimmed strings with max lengths, image type/size.
- Server generates all prices, locks, keys, order totals, timestamps, and role/approval defaults. Ignore any client-sent price/role/total fields.
- SQL queries use prepared statements; never string-concatenate untrusted input.
- File uploads: allowlisted MIME/extensions, size limit 2 MB, randomized generated names, never use original path/name, store outside static route root config control.
- Dev mailbox endpoint gated to admin and `ENABLE_DEV_MAILBOX !== 'false'`.
- JWT secret and optional SMTP credentials from env; `.env` gitignored; `.env.example` documents variables without secrets.
- HTML in email templates escapes user-provided strings.

---

## 11. Milestones and definitions of done (DOD)

Each milestone ends with a local commit (never push) and updated `PROGRESS.md`/`MENTAL_MAP.md`.

### M0 — Context bootstrap
**Deliverables:** `AGENTS.md`, `SPEC.md`, `PROGRESS.md`, `MENTAL_MAP.md`, updated `README.md` (without listing documentation files), commit including existing `REQUIREMENTS.md`/`DOCS-GENERAL.md`.
**DOD:**
- [x] All context documents exist and agree on stack, scope, pricing, data model, milestones.
- [x] Pricing constants, roles, and decisions recorded.
- [x] Local commit created; no remote operations.

### M1 — Foundation and scaffolding
**Deliverables:** `frontend/` Angular app (Angular Material dark theme, routing shell, `/api/health` check), `backend/` Express TS app with config, SQLite connection + migration runner, health endpoint, error envelope, Socket.IO bootstrap, `StorageService` local adapter skeleton, `MailService` outbox skeleton, `.gitignore`, `.env.example`, npm scripts, lint/typecheck/unit-test setup, README run instructions updated with actual commands.
**DOD:**
- [x] `npm install` instructions documented; dependencies installed in repo.
- [x] Backend starts, initializes SQLite schema, responds `GET /api/health` with `{status:"ok", timestamp}`.
- [x] Frontend builds and displays dark-themed shell calling health endpoint.
- [x] Backend unit test runner executes at least one passing smoke test; frontend unit test config works with at least one passing test.
- [x] `backend/uploads/`, `backend/data/`, `backend/mail-outbox/`, `.env` gitignored; `.env.example` documented.
- [x] No Docker/cloud dependencies; MENTAL_MAP/PROGRESS updated.

### M2 — Authentication, roles, vendor approval, admin seed
**Deliverables:** Register/login/logout/me endpoints, JWT + bcryptjs, auth/role/approval middleware, luck initialization, heartbeat endpoint, seed script creating admin (+ optional demo accounts), Angular login/register/pending-approval pages, guards, interceptor, logout, registration email in outbox.
**DOD:**
- [x] Customer registration logs in immediately, creates approver status `APPROVED`, initializes luck state, writes welcome email.
- [x] Vendor registration creates `PENDING` vendor; login works but vendor APIs return `403`; `/pending-approval` shown.
- [x] Admin seeded via script; admin-only APIs/route access enforced; customers/vendors rejected with `403`.
- [x] Duplicate username/email, bad credentials, invalid inputs return correct errors without leaking password hashes.
- [x] Unit tests for auth service/middleware/validation pass; Angular lint/build/tests pass; docs updated.

### M3 — Shops, catalog, media storage
**Deliverables:** Vendor shop CRUD + logo upload; listing CRUD + cover upload; admin shop listing; catalog/shop/listing endpoints with search/filter/platform; Angular catalog/shop/listing pages (without live pricing finalization, using placeholder or initial price display), vendor dashboard shop/listing management with image previews; StorageService implemented with local adapter and static serving; demo seed data (shops, listings, images optional).
**DOD:**
- [x] Approved vendor can create/edit shop, upload/change logo, create/edit/delete listings, upload covers; pending/non-owner requests rejected.
- [x] Images persisted under `backend/uploads/`, served at `/uploads/*`, type/size validation enforced, old files cleaned on replace/delete.
- [x] Customer catalog lists active listings, search + platform/shop filters work, shop/listing detail accessible; inactive/deleted items hidden.
- [x] Admin can list/edit/delete shops.
- [x] Unit tests for storage validation/shop-listing ownership pass; Angular build/tests pass; docs updated.

### M4 — Personalized pricing engine and live updates
**Deliverables:** Pricing config, `PricingEngine` (pure deterministic function/config), distribution/luck/pity logic, `PricingService` persistence, price roll history, 60s per-user refresh scheduler for connected users, Socket.IO auth + `price:updated` emission, listing price breakdown + luck/pity UI + heartbeat service, admin seed unaffected.
**DOD:**
- [x] Formula, weights, luck interpolation, rounding, minimum final price, forced pity, favorable reset, purchase reset, 5-day inactivity reset implemented exactly per §6.
- [x] Unit tests cover every pricing rule deterministically with seeded RNG (including tier boundaries, pity threshold/forced tier, luck 0/0.5/1, reset rules, cents rounding).
- [x] Prices are per user+listing, refresh every 60s for connected users and emit `price:updated`; UI updates without refresh and shows base/tax/margin/final/luck/pity/roll history.
- [x] Client never sends price values; server authoritative; non-authenticated sockets rejected.
- [x] Angular build/tests pass; docs updated.

### M5 — Cart, price locks, checkout, orders, real-time, email
**Deliverables:** Cart endpoints with 2h locks/expiry/refresh; multi-shop cart UI with countdown; mock checkout transactional flow with stock decrement, order/items/keys creation, luck/pity resets, confirmation email; order delivery scheduler + periodic sweep + real-time `order:updated`; order history/detail UI; socket updates for stock/orders; registration and confirmation email templates in outbox + `.eml` files.
**DOD:**
- [x] Cart supports multiple shops, quantities, expired-lock state, refresh-requote, totals; lock immutable to price ticks/vendor edits until expiry.
- [x] Checkout succeeds end-to-end across two shops; atomic rollback on expired lock/out-of-stock/inactive listing; stock cannot go negative; keys unique mock codes generated and stored per item.
- [x] Pending order shows countdown; server transitions to `DELIVERED` at `deliversAt` (timer + sweep after restart) and pushes real-time update; order history/detail show per-shop breakdown and keys.
- [x] Confirmation email contains order summary and keys; written to `emails` + `.eml`; registration email still works; admin dev mailbox displays them.
- [x] Unit tests for cart locks, checkout transaction/rollback, key generation, order transition/email content pass; Angular build/tests pass; docs updated.

### M6 — Admin operations, vendor orders, polish
**Deliverables:** Admin account management table (edit/deactivate/delete, approve/reject vendors) + admin shops UI; vendor orders view; real-time `user:updated`/catalog events for vendor/admin edits; dev mailbox UI; notifications/loading/empty/error states; responsive dark Material polish; comprehensive demo seed script (admin, approved/pending vendors, customers, shops, listings with images/stock).
**DOD:**
- [x] Admin can view account table, approve/reject vendors, edit/deactivate/delete users (admin self-protection), edit/delete shops; vendor approval/unapproval takes effect on access and live UI.
- [x] Approved vendor sees orders containing own items; vendor/admin edits update catalog live via Socket.IO.
- [x] Admin dev mailbox UI lists and renders emails; all five course key features demonstrable from seeded data without internet.
- [x] All prior unit tests pass; new admin/vendor perms tests pass; no critical bugs in PROGRESS; docs updated.

### M7 — Final QA, documentation, and polish
**Deliverables:** Full test/lint/build sweep, bug cleanup, README completed (setup, run commands, demo credentials, feature overview without listing documentation files), final MENTAL_MAP diagrams/contracts, final PROGRESS status/caveats, seed reset instructions.
**DOD:**
- [x] Clean install and documented run steps verified locally; backend/frontend tests, typecheck, lint, builds pass.
- [x] Manual end-to-end demo flow works offline: register customer → heartbeat/luck → observe price tick/pity → vendor create/upload → admin approve → cart lock/countdown → checkout email → real-time delivery → admin account table.
- [x] No open high/critical bugs; caveats documented; final local commit created; nothing pushed.

---

## 12. Unit test plan (minimum)

- **Pricing engine:** formula per tier, rounding to cents, min 1 cent, base/lucky weight interpolation at luck 0/0.5/1, weighted selection with seeded RNG, negative margin tiers, pity counter increment/reset, forced negative at threshold, 5-day inactivity reset, purchase reset (luck + purchased listing pity), price lock snapshot/expiry logic.
- **Auth/roles:** register customer/vendor normalization/validation, duplicate email/username, password hashing/verification, login identifier username/email, inactive/rejected denial, vendor pending 403, admin-only access, admin self-protection, seed admin creation.
- **Catalog/storage:** ownership checks for vendor shop/listing edits, image MIME/size validation and filename sanitization, static URL generation, deleting replaced files, admin shop delete behavior.
- **Orders/cart:** add/update/remove cart with quantity/stock bounds, lock expiry detection/refresh, multi-shop checkout totals, atomic rollback on expired lock/out-of-stock/inactive listing, stock decrement, unique key generation, order transition due check, email template includes totals/keys, heartbeats credit cap and visibility rules (service-level).
- **Admin:** approval changes enforcement, user edit/delete constraints, no password hashes in responses.

## 13. Decisions log and assumptions

- **2026-12-15:** Stack fixed: Angular + Material dark; Express/TS + `better-sqlite3`; Socket.IO; local FS storage with service abstraction; local outbox email + optional SMTP adapter; no Docker.
- **2026-12-15:** Email/password only (no OAuth). One role per account; admin seed-only; vendor approval required.
- **2026-12-15:** Pricing constants: EUR, 19% tax, margin tiers [-20%,+50%], 60s refresh for connected users, luck max over 60 min active time, pity threshold 10, resets on purchase/5 days inactivity, 2h cart price lock, 60s default order delivery delay.
- **2026-12-15:** One shop per vendor (unique owner) for simplicity; multi-shop cart creates a single order containing items grouped by shop.
- **2026-12-15:** Pricing constants/distribution are tunable in one config file; any future change must update §6 and tests together.
- **Assumption:** Local demo requires internet only for initial `npm install` (Angular CLI/package downloads); runtime demo is offline. If package downloads fail in this environment, stop and ask the user for setup help.
- **2026-12-15 — M3/M4 implementation clarifications:** One shop per vendor; catalog/shop/listing responses include server-computed `price` breakdown (`basePriceCents`, `taxCents`, `marginRate`, `marginCents`, `finalPriceCents`, `luckFactor`, `pityCount`, `rolledAt`); `GET /api/listings/:id` returns `{listing, recentRolls}` and `GET /api/listings/:id/price-history` returns `{rolls}`. Socket.IO emits `price:updated {listingId, price}` per 60s connected-user tick; order scheduler polls every 1s (with startup sweep) rather than per-order timers.
- **2026-12-15 — M5/M6 implementation clarifications:** Cart endpoints return `{cart: {items, totals}}`; checkout returns `201 {order}`; orders list `{orders}`, detail `{order}`; dev mailbox endpoints live under `/api/dev/mailbox` (admin-only, `ENABLE_DEV_MAILBOX` gate), matching the admin section of §8.5. `PATCH /api/admin/users/:id` cannot change roles and only allows `approvalStatus` for vendors; admin delete/deactivate self protections return 409. Vendor orders return only own-shop items with recalculated own totals. Demo seed script is `npm run seed:demo` (idempotent; demo accounts documented in `README.md`). All milestone DOD items above are complete; local commits only, nothing pushed.
