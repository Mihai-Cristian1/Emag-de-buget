# MENTAL_MAP.md — The One Stop Shop

Living mental map of architecture, structure, data, and key contracts. Update whenever files, schemas, events, or service contracts change. The project is feature-complete through M7; this file describes the implemented system.

## 1. High-level architecture

```text
┌──────────────────────────── Browser (Angular SPA, Material dark) ───────────────────────────┐
│  Features: auth · catalog · listing detail · cart · orders · vendor · admin · dev-mailbox    │
│  Core: AuthService (JWT/localStorage) · ApiClient (HTTP interceptor) · RealtimeService       │
│        EngagementService (visible-tab heartbeat 15s) · route guards (auth/role/approved)     │
└───────────────┬──────────────────────────────────────────────────┬───────────────────────────┘
                │ HTTP JSON /api (REST)                             │ WebSocket Socket.IO
                ▼                                                  ▼
┌──────────────────────────── Backend (Express + TypeScript) ──────────────────────────────────┐
│  routes → controllers → services → repositories → SQLite (better-sqlite3)                     │
│  Middlewares: JWT auth · role/approval guards · zod validation · error envelope · multer     │
│  Services: AuthService · PricingService · PricingEngine · EngagementService · CartService     │
│            OrderService · OrderScheduler · CatalogService · AdminService · StorageService     │
│            MailService · RealtimeService (Socket.IO gateway)                                 │
└───────┬────────────────────────┬───────────────────────┬────────────────────┬─────────────────┘
        │                        │                       │                    │
        ▼                        ▼                       ▼                    ▼
  SQLite file             backend/uploads/        backend/mail-outbox/   optional SMTP
  backend/data/app.db     (covers/logos)          (.eml + emails table)  (env adapter)
```

- Runtime is fully local/offline after `npm install`: SQLite file, local uploads, local outbox, local Socket.IO.
- Frontend and backend run as two dev processes (likely ports 4200 and 3000; confirm in M1 README).
- Server is authoritative for all prices, locks, roles, stock, keys, and order transitions.

## 2. Repository file tree

### Final tree (after M7)

```text
/
├── .gitignore
├── AGENTS.md
├── SPEC.md
├── PROGRESS.md
├── MENTAL_MAP.md
├── README.md
├── REQUIREMENTS.md          (read-only)
├── DOCS-GENERAL.md          (read-only)
├── frontend/                              (Angular 22 + Material dark, Vitest, ESLint)
│   ├── angular.json                       (serve proxyConfig -> proxy.conf.json)
│   ├── proxy.conf.json                    (/api, /uploads, /socket.io -> localhost:3000)
│   ├── eslint.config.js
│   ├── package.json / tsconfig*.json
│   ├── README.md
│   └── src/
│       ├── index.html                     (no external font/icon requests)
│       ├── styles.scss                    (Material dark theme, system font)
│       ├── main.ts
│       └── app/
│           ├── app.ts / app.html / app.scss / app.spec.ts   (toolbar shell + auth links/user + logout)
│           ├── app.config.ts              (router + HttpClient with authInterceptor + AuthService.initialize initializer)
│           ├── app.routes.ts              ('' Home; login/register guest; pending-approval; catalog auth; lazy)
│           ├── core/api/api-error.ts      (getApiErrorMessage)
│           ├── core/api/health.service.ts (GET /api/health)
│           ├── core/auth/auth.models.ts   (User, Role, ApprovalStatus, AuthResponse, MeResponse, RegisterPayload)
│           ├── core/auth/auth.service.ts  (signals, localStorage token, login/register/refresh/initialize/logout)
│           ├── core/auth/auth.interceptor.ts (Bearer JWT on /api/*)
│           ├── core/auth/auth.guards.ts   (authGuard, guestGuard, pendingApprovalGuard, roleGuard, approvedVendorGuard, landingUrlFor)
│           ├── core/auth/*.spec.ts        (auth service + guards tests)
│           ├── core/catalog/catalog.models.ts  (Platform, Shop, Listing, PricedListing, CatalogListing, PriceBreakdown, PriceRoll, AdminShop, payloads)
│           ├── core/catalog/catalog.service.ts (getShops/getShop/getListings/getListing/getPriceHistory)
│           ├── core/realtime/realtime.service.ts (Socket.IO client; price/stock/order/catalog/user updated Subjects; auth token lifecycle)
│           ├── core/engagement/engagement.service.ts (15s visible-tab heartbeat, luck signal)
│           ├── core/cart/cart.models.ts + cart.service.ts (CartView/CartItem + cart CRUD/refresh API mapping)
│           ├── core/orders/order.models.ts + orders.service.ts (Order/OrderItem/OrderUpdatedEvent + checkout/list/detail)
│           ├── core/vendor/vendor.service.ts   (shop/listings CRUD, logo/cover upload, getOrders)
│           ├── core/admin/admin.models.ts      (AdminUser, AdminUserUpdate, EmailRecord)
│           ├── core/admin/admin.service.ts     (admin users/shops/dev-mailbox API mapping)
│           ├── shared/money.pipe.ts       (MoneyPipe EUR cents formatting)
│           ├── shared/countdown.ts        (formatRemaining/isPast helpers for locks and delivery timers)
│           ├── shared/listing-card/       (ListingCard: cover, final personalized price, base/margin, shop link)
│           └── features/
│               ├── home/                  (health status card)
│               ├── auth/login/            (LoginPage reactive form)
│               ├── auth/register/         (RegisterPage reactive form + customer/vendor role)
│               ├── auth/pending-approval/ (PendingApprovalPage with status refresh/logout + live user:updated)
│               ├── catalog/               (CatalogPage filters + live priced/stock/catalog-reload listing grid + spec)
│               ├── shop-detail/           (ShopDetailPage header + live priced/stock/catalog-reload listings)
│               ├── listing-detail/        (ListingDetailPage price/luck/pity/history + add-to-cart + live price/stock/catalog)
│               ├── cart/                  (CartPage 2h lock countdown, refresh expired, quantities, totals, mock checkout)
│               ├── orders/                (OrdersPage history with live countdowns; OrderDetailPage live status + revealed keys)
│               ├── vendor/                (VendorDashboardPage shop/logo + listing/cover CRUD + orders card)
│               ├── admin/admin-users.ts   (AdminUsersPage account table/edit/approve/reject/toggle/delete + live updates)
│               ├── admin/admin-shops.ts   (AdminShopsPage table edit/hide/delete shops)
│               └── dev-mailbox/           (DevMailboxPage outbox list + HTML/plain preview)
└── backend/                               (Express 5 + TS + SQLite, Vitest, ESLint)
    ├── package.json / tsconfig*.json / vitest.config.mts / eslint.config.mjs
    ├── .env.example                       (env incl. seed admin vars)
    ├── src/
    │   ├── config/env.ts                  (loadConfig + AppConfig)
    │   ├── config/pricing.ts              (PRICING constants)
    │   ├── db/connection.ts               (openDatabase, pragmas)
    │   ├── db/migrations.ts               (version 1 full schema SQL)
    │   ├── db/migrate.ts                  (runMigrations + schema_migrations)
    │   ├── db/seed.ts                     (seedAdmin, defaults admin/Admin123!, runnable via npm run seed)
    │   ├── db/seedDemo.ts                 (seedDemoData idempotent admin/vendors/customer/shops/listings + generated PNG assets; npm run seed:demo)
    │   ├── middlewares/auth.ts            (createRequireAuth, requireRole, requireApprovedVendor)
    │   ├── middlewares/errorHandler.ts    (AppError, StorageError mapping, notFoundHandler, errorHandler)
    │   ├── middlewares/validate.ts        (validateBody zod middleware for future routes)
    │   ├── middlewares/upload.ts          (createImageUpload multer memory + MIME/size/error mapping)
    │   ├── storage/StorageService.ts      (interfaces + MIME/size constants)
    │   ├── storage/LocalStorageAdapter.ts (local save/delete + traversal guard)
    │   ├── mail/MailService.ts            (interfaces + MailError)
    │   ├── mail/OutboxMailService.ts      (emails table + .eml writer + list/get)
    │   ├── mail/templates.ts              (welcome, vendor_pending builders + HTML escaping)
    │   ├── repositories/userRepository.ts (UserRow/UserRecord mapping, lookups, create)
    │   ├── repositories/luckRepository.ts (user_luck CRUD, touchAccess, inactivity reset + pity reset)
    │   ├── repositories/shopRepository.ts (shops CRUD, active list, admin list with owner, dynamic update)
    │   ├── repositories/listingRepository.ts (listings CRUD, catalog active filters, cover URLs by shop, listActiveBasePrices)
    │   ├── repositories/priceRepository.ts (user_prices upsert/find, price_rolls insert/list + prune 100)
    │   ├── repositories/cartRepository.ts (cart joined listing/shop queries, CRUD rows, snapshot lock update)
    │   ├── repositories/orderRepository.ts (orders/items/keys create/read, due pending, mark delivered, decrement stock)
    │   ├── services/authService.ts        (register/login/me/authenticateToken, zod validation, JWT)
    │   ├── services/engagementService.ts  (touchAccess, heartbeat credit cap, 5-day reset, resetAfterPurchase)
    │   ├── services/pricingEngine.ts      (pure PricingEngine: luck, weighted margin tiers, forced pity, computePrice, roll)
    │   ├── services/pricingService.ts     (ensure/get/roll prices, history, base-price change re-roll, resets)
    │   ├── services/pricingScheduler.ts   (per-user 60s interval refcounted by socket connections)
    │   ├── services/cartService.ts        (cart view/totals, lock snapshots, expiry, refresh, stock/ownership checks)
    │   ├── services/orderService.ts       (atomic checkout transaction, keys, email, resets, due delivery emitter, vendor orders)
    │   ├── services/orderScheduler.ts     (1s poll + startup sweep for due PENDING orders)
    │   ├── services/adminService.ts       (admin users list/edit/delete, vendor approval, protections, user:updated emit)
    │   ├── services/shopService.ts        (vendor/admin shop CRUD + logo upload + cleanup + priced shop detail + shop events)
    │   ├── services/listingService.ts     (vendor listing CRUD + cover upload + priced catalog/detail/history/ownership + listing events)
    │   ├── routes/authRoutes.ts           (/api/auth/register, login, me)
    │   ├── routes/engagementRoutes.ts     (/api/engagement/heartbeat)
    │   ├── routes/catalogRoutes.ts        (/api/shops, /api/shops/:id, /api/listings, /api/listings/:id, /:id/price-history)
    │   ├── routes/vendorRoutes.ts         (/api/vendor/shop, /shop/logo, /listings, /listings/:id, /cover, /orders)
    │   ├── routes/adminRoutes.ts          (/api/admin/users GET/PATCH/DELETE, /api/admin/shops GET/PATCH/DELETE)
    │   ├── routes/cartRoutes.ts           (/api/cart GET, /items POST, /items/:id PATCH/DELETE, /items/:id/refresh POST)
    │   ├── routes/orderRoutes.ts          (/api/orders/checkout POST, /api/orders GET, /api/orders/:id GET)
    │   ├── routes/devRoutes.ts            (/api/dev/mailbox GET + /:id GET, admin-only, ENABLE_DEV_MAILBOX gate)
    │   ├── realtime/socket.ts             (Socket.IO JWT handshake, rooms, pricing/order schedulers, bus->events)
    │   ├── realtime/realtimeBus.ts        (typed pub/sub: order/stock/listing/shop/user updates)
    │   ├── types/domain.ts                (Role, ApprovalStatus, UserDTO, LuckSummary, Shop, Listing, PricedListing, CatalogListing...)
    │   ├── types/pricing.ts               (PriceBreakdown, PriceRollRecord, ListingPrice)
    │   ├── types/cart.ts                  (CartView, CartItemDTO, CartListingSummary, CartTotals)
    │   ├── types/order.ts                 (OrderDTO, OrderItemDTO, OrderStatus)
    │   ├── types/express.d.ts             (Request.user augmentation)
    │   ├── utils/luck.ts                  (computeLuckFactor)
    │   ├── utils/keys.ts                  (generateMockKey XXXX-XXXX-XXXX-XXXX)
    │   ├── utils/request.ts               (requireUser, parsePositiveId)
    │   ├── validation/auth.ts             (registerSchema, loginSchema)
    │   ├── validation/catalog.ts          (shop/listing create/update schemas, catalog query, PLATFORM_VALUES)
    │   ├── validation/cart.ts             (addCartItemSchema, updateCartItemSchema)
    │   ├── validation/admin.ts            (adminUserUpdateSchema)
    │   ├── validation/parse.ts            (parseInput helper)
    │   ├── context.ts                     (AppContext with services + realtimeBus, createContext, closeContext)
    │   ├── app.ts                         (Express app, CORS, /uploads static, health, auth/engagement/vendor/admin/cart/orders/dev/catalog routes, errors)
    │   └── server.ts                      (http + socket listen, orderScheduler start, graceful shutdown stops schedulers)
    └── tests/                             (health, migrations, storage, mail, pricing-config, auth, engagement, seed, seed-demo, catalog, pricing-engine, pricing-service, pricing-api, realtime, orders, admin-users)
```

### Feature module layout (implemented M2–M6)

```text
frontend/src/app/
├── core/
│   ├── auth/                              (AuthService, authInterceptor, guards)
│   ├── realtime/                          (RealtimeService socket wrapper)
│   └── engagement/                        (heartbeat service)
├── shared/                                (money/date pipes, UI helpers)
└── features/
    ├── auth/                              (login, register, pending-approval)
    ├── catalog/                           (catalog, shop, listing detail)
    ├── cart/
    ├── orders/
    ├── vendor/
    ├── admin/
    └── dev-mailbox/

backend/src/
├── db/seed.ts
├── middlewares/                           (auth, roles, validation, upload)
├── routes/
├── controllers/
├── services/                              (pricing, engagement, cart, orders, scheduler...)
├── repositories/
├── realtime/                              (socket auth/rooms + event emitters)
└── utils/                                 (money, keys, random, time)
backend/data/                              (gitignored app.db)
backend/uploads/                           (gitignored)
backend/mail-outbox/                       (gitignored .eml)
```

## 3. Domain model / ER diagram

```text
users (1) ──< (1) user_luck
  │ 1
  │ owns (0..1)
  ▼
shops (1) ──< listings (1) ──< user_prices (0..1 per user)
                    │              ▲
                    │              └── user (N)  [UNIQUE(user_id, listing_id)]
                    │
                    ├──< cart_items >── users         [price snapshot + lockedUntil]
                    ├──< order_items
                    └──< price_rolls >── users        [history, last 100 per pair]

orders (N) ──> users (owner)
  │ 1
  ├──< order_items (shop snapshot, price snapshot, quantity)
  │       │ 1
  │       └──< order_item_keys (mock key codes, UNIQUE)
  └── status: PENDING ──(deliversAt due)──> DELIVERED
                 └──> CANCELLED (reserved)

emails (outbox: template, to, subject, text/html, status, createdAt)
                                                                  [created_at not shown on all tables]
```

Key invariants:
- One shop per vendor (`shops.owner_id UNIQUE`).
- One cart per user represented by `cart_items` rows, `UNIQUE(user_id, listing_id)`.
- All money integer euro cents; margin rates REAL in `[-0.20, 0.50]`.
- Order/item rows snapshot prices and listing/shop names so later edits don't rewrite history.
- Keys generated per purchased unit and stored in `order_item_keys`.

## 4. Pricing engine contract (M4)

Config module `backend/src/config/pricing.ts`:

```ts
export const PRICING = {
  TAX_RATE: 0.19,
  MARGIN_TIERS: [
    { rate: -0.20, baseWeight: 1,  luckyWeight: 15 },
    { rate: -0.10, baseWeight: 4,  luckyWeight: 20 },
    { rate:  0.00, baseWeight: 10, luckyWeight: 20 },
    { rate:  0.10, baseWeight: 25, luckyWeight: 20 },
    { rate:  0.20, baseWeight: 30, luckyWeight: 12 },
    { rate:  0.35, baseWeight: 20, luckyWeight: 8  },
    { rate:  0.50, baseWeight: 10, luckyWeight: 5  },
  ],
  PRICE_REFRESH_MS: 60_000,
  LUCK_MAX_SECONDS: 3_600,
  HEARTBEAT_MAX_CREDIT_SECONDS: 30,
  PITY_THRESHOLD: 10,
  PITY_INACTIVITY_DAYS: 5,
  PRICE_LOCK_MS: 7_200_000,
  ORDER_DELIVERY_DELAY_SECONDS: 60,
} as const;

export interface RandomSource { next(): number; } // uniform [0,1), injectable for tests
```

Implemented contracts:

```ts
// backend/src/types/pricing.ts
interface PriceBreakdown {
  basePriceCents: number; taxCents: number;
  marginRate: number; marginCents: number; finalPriceCents: number;
  luckFactor: number; pityCount: number; rolledAt: string;
}
interface PriceRollRecord extends PriceBreakdown {
  id: number; userId: number; listingId: number;
  pityBefore: number; pityAfter: number; forcedPity: boolean;
}
interface ListingPrice { listingId: number; price: PriceBreakdown; }

// backend/src/services/pricingEngine.ts
class PricingEngine {
  constructor(options?: { rng?: RandomSource }); // default Math.random
  luckFactor(accumulatedActiveSeconds: number): number;
  rollMargin(luckFactor: number, pityCount: number): { marginRate: number; pityAfter: number; forcedPity: boolean };
  computePrice(basePriceCents: number, marginRate: number): { taxCents; marginCents; finalPriceCents };
  roll(basePriceCents: number, luckFactor: number, pityCount: number): PriceComputation; // incl pityBefore/pityAfter/forcedPity
}

// backend/src/services/pricingService.ts
class PricingService {
  ensureUserPrices(userId: number, at?: Date): void;                 // active listings in active shops; create/re-roll if base changed
  rollForUserListing(userId: number, listingId: number, at?: Date): PriceBreakdown;
  rollAllForUser(userId: number, at?: Date): ListingPrice[];         // 60s tick
  getUserPrice(userId: number, listingId: number, at?: Date): PriceBreakdown;
  getPricesForListings(userId: number, listingIds: readonly number[], at?: Date): Map<number, PriceBreakdown>;
  getPriceHistory(userId: number, listingId: number, limit?: number): PriceRollRecord[];
}

// backend/src/services/pricingScheduler.ts
class PricingScheduler {
  constructor(options: { refreshMs?; rollAllForUser; onPrices; onError? });
  addConnection(userId: number): void;    // refcounted per user; starts setInterval on first
  removeConnection(userId: number): void; // clears interval when last connection closes
  stopAll(): void;
  activeUserCount(): number;
}
```

Rules summary (details in `SPEC.md` §6):
- `luckFactor = min(1, activeSeconds/3600)`.
- Effective weight = `base + luck * (lucky - base)`; forced pity draws -20%/-10% with equal weights.
- Pity per user+listing; `pityCount >= 10` forces negative tier; favorable (`margin <= 0`) or purchase resets; 5-day inactivity resets luck + all pity.
- Refresh scheduler runs per connected user with active socket(s), every 60s; persists `user_prices` + appends `price_rolls` (pruned to 100), emits `price:updated` payload `{listingId, price}` to `user:{id}`.

## 5. Auth/roles contract (M2)

```ts
type Role = 'CUSTOMER' | 'VENDOR' | 'ADMIN';
type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

interface UserDTO { id; username; email; role; approvalStatus; isActive; createdAt; updatedAt; }

class AuthService {
  register(input: unknown): Promise<{ token: string; user: UserDTO }>; // zod-validated, CUSTOMER APPROVED / VENDOR PENDING, sends welcome/vendor_pending email
  login(input: unknown): { token: string; user: UserDTO };          // identifier = email or username; rejects inactive/rejected 403
  me(userId: number): { user: UserDTO; luck: LuckSummary };
  authenticateToken(token: string): AuthenticatedUser;              // verifies JWT, reloads fresh user from DB, blocks inactive/rejected
}

class EngagementService {
  touchAccess(userId: number, at?: Date): void;
  applyInactivityResetIfNeeded(userId: number, at?: Date): boolean; // >5 days -> luck active time 0 + all user pity 0
  heartbeat(userId: number, at?: Date): LuckSummary;                // credits min(elapsed, 30s), caps at 3600s
}

// Middleware factories: createRequireAuth(authService) -> requireRole(...roles) -> requireApprovedVendor
// Socket handshake verifies JWT and joins rooms; token auth reloads fresh user from DB so approvals/deactivation apply immediately.

class AdminService { // M6
  listUsers(): AdminUserDTO[]; // includes luck summary, no hashes
  updateUser(actingAdminId, userId, rawInput): AdminUserDTO; // username/email/isActive/approvalStatus(vendor only), self/last-admin guards
  deleteUser(actingAdminId, userId): void; // non-admin only; emits user:updated deleted
}
```

Seed script `npm run seed` creates initial `ADMIN` idempotently with defaults `admin` / `admin@onestopshop.local` / `Admin123!` (env overrides `SEED_ADMIN_*`); never self-registerable. `npm run seed:demo` adds idempotent demo users/shops/listings with generated PNG assets. Vendor pending blocks `/api/vendor/*` with `403 VENDOR_NOT_APPROVED`. Frontend token stored in `localStorage` key `oss_auth_token`; `AuthService.initialize()` runs as app initializer to restore `/api/auth/me`. Admin landing URL is `/admin/users`; customers/approved vendors land on `/catalog`; pending/rejected vendors land on `/pending-approval`.

## 6. Storage contract (M1 skeleton, M3 full)

```ts
interface StoredFile { url: string; relativePath: string; size: number; mimeType: string; }

interface StorageService {
  saveImage(file: { buffer: Buffer; mimetype: string; size: number }, folder: 'logos' | 'covers'): Promise<StoredFile>;
  deleteByUrl(url: string): Promise<void>;
}

class LocalStorageAdapter implements StorageService {
  // writes randomized filename under backend/uploads/<folder>/; rejects non jpeg/png/webp or >2MB;
  // served statically via /uploads; deleteByUrl prevents path traversal.
}
```

Local adapter writes randomized safe filenames, removes previous file on replace/delete, and returns `/uploads/{folder}/{filename}`.

## 7. Mail contract (M1 skeleton, M2/M5 templates)

```ts
interface MailMessage { to: string; subject: string; text: string; html: string; template: string; }

interface MailService {
  send(message: MailMessage): Promise<void>; // persists row in emails + writes .eml to mail-outbox; optional SMTP adapter
  list(): EmailRecord[];                    // admin dev mailbox
  get(id: number): EmailRecord | null;
}

// Templates planned: welcome, vendor_pending, order_confirmation (includes breakdown + mock keys)
```

## 8. Cart/order contracts (implemented M5)

```ts
class CartService {
  getCart(userId, at?): CartView;             // joined listing/shop, expired flag, line totals, cart totals
  addItem(userId, rawInput, at?): CartView;   // snapshot current personalized price, lockedUntil = now + 2h; existing lock preserved if unexpired, refreshed if expired
  updateQuantity(userId, itemId, rawInput, at?): CartView; // preserves lock; stock/availability check
  removeItem(userId, itemId, at?): CartView;
  refreshItem(userId, itemId, at?): CartView; // re-snapshot current price + new 2h lock
}

class OrderService {
  checkout(userId): Promise<OrderDTO>; // SQLite transaction validates locks/active/stock; decrements stock;
                                       // inserts order PENDING (deliversAt=now+delay), items, unique keys;
                                       // clears cart; resets luck + purchased pity; then sends confirmation email + emits stock:updated
  deliverDueOrders(at?): OrderDTO[];   // PENDING with deliversAt <= at -> DELIVERED; emits order:updated via bus
  listUserOrders(userId): OrderDTO[];
  getUserOrder(userId, orderId): OrderDTO; // own only (404 otherwise)
}

class OrderScheduler {
  start(): void;  // immediate sweep + setInterval (default poll 1000ms); started in server.ts
  stop(): void; sweep(): void;
}
```

Order lifecycle:

```text
[cart] --checkout (mock payment, atomic)--> PENDING (paidAt=now, deliversAt=now + ORDER_DELIVERY_DELAY_SECONDS)
PENDING --OrderScheduler sweep at deliversAt--> DELIVERED (deliveredAt=now)
CANCELLED reserved (not in core flow)
```

API responses: cart endpoints return `{ cart: CartView }`; checkout `201 { order }`; list `{ orders }`; detail `{ order }`; dev mailbox `{ emails }` / `{ email }`.

Real-time events (Socket.IO):
- JWT handshake (`auth.token`; rejects missing/invalid with `UNAUTHORIZED`); joins `user:{id}`, `catalog`, plus `admin` for admins and `vendor:{shopId}` for approved vendors.
- `price:updated {listingId, price}` to user room on each 60s scheduler tick (configurable `priceRefreshMs` for tests).
- `stock:updated {listingId, stock}` to `catalog` room on checkout.
- `order:updated {orderId, status, deliversAt, deliveredAt}` to user room + affected vendor rooms on delivery.
- `listing:updated {listingId, deleted?}` and `shop:updated {shopId, deleted?}` to `catalog` on vendor/admin shop/listing/cover/logo mutations.
- `user:updated {userId, deleted?, approvalStatus?, isActive?, role?}` to target user room + `admin` room on admin account changes.
- Angular `RealtimeService` exposes `priceUpdated$`, `stockUpdated$`, `orderUpdated$`, `catalogUpdated$`, `userUpdated$`; catalog/shop/listing/pending-approval/vendor-orders/admin-accounts screens subscribe and refresh live.

## 9. Frontend mental map (planned)

- `core/auth/AuthService`: signal `currentUser`, token persistence in localStorage, `login/register/logout`, role helper flags.
- `core/api`: typed DTO interfaces mirroring API/Ekl events; `authInterceptor`; error normalization.
- `core/realtime/RealtimeService`: wraps Socket.IO client, attaches JWT in `auth.token`, exposes event streams; components/feature services subscribe and refresh data on events/reconnect.
- `core/engagement/EngagementService`: heartbeat interval 15s only while authenticated and `document.visibilityState === 'visible'`.
- Guards: `authGuard`, `guestGuard`, `pendingApprovalGuard`, `roleGuard(...roles)`, `approvedVendorGuard`; lazy-loaded feature routes.
- Route map (complete): `/`, `/login`, `/register`, `/pending-approval`, `/catalog`, `/shops/:id`, `/listings/:id`, `/cart`, `/orders`, `/orders/:id`, `/vendor`, `/admin/users`, `/admin/shops`, `/dev-mailbox`.
- Services: `CartService` (cart CRUD/refresh), `OrdersService` (checkout/getOrders/getOrder), `AdminService` (users/shops/dev mailbox), `VendorService` (shop/listings/orders), `RealtimeService` streams `priceUpdated$`, `stockUpdated$`, `orderUpdated$`, `catalogUpdated$`, `userUpdated$`; `EngagementService` heartbeat; `AuthService` session.
- Pages: listing detail adds to cart and reveals keys in order detail once delivered; cart counts down locks locally every second and disables checkout when any lock expired; orders list/detail subscribe to `orderUpdated$`.

Component boundary pattern: page/smart component loads data via feature service, subscribes to realtime, passes data to presentational Material components; never computes prices locally.

## 10. Key flows (sequence diagrams, text)

### Registration & vendor approval
```text
Visitor -> Angular register form -> POST /api/auth/register
  -> AuthService validates, hashes password (bcryptjs), inserts user (CUSTOMER APPROVED / VENDOR PENDING)
  -> creates user_luck row, writes welcome/vendor_pending email via MailService
  -> returns JWT + user; Angular stores token, AuthService sets currentUser
  -> Admin later: PATCH /api/admin/users/:id {approvalStatus:"APPROVED"}
     -> emits user:updated to user:{vendorId}; vendor can now access /api/vendor/*
```

### Price roll & live update
```text
Login/Catalog load -> PricingService.ensureUserPrices(userId)
  -> lazy 5-day reset check; initial rolls persist user_prices + price_rolls
Socket connect (JWT verified) -> joins user:{id}, catalog
Every 60s while user connected -> PricingService.rollAllForUser
  -> EngagementService luck + user_prices pity -> PricingEngine weighted margin/pity
  -> persist user_prices + roll history -> socket emit price:updated to user:{id}
Angular RealtimeService -> updates listing price signal -> price breakdown UI re-renders
Heartbeat (15s visible tab) -> POST /api/engagement/heartbeat -> luck grows up to 60 min
```

### Add to cart → checkout → delivery (implemented M5)
```text
Customer clicks Add to cart -> POST /api/cart/items {listingId, quantity}
  -> CartService snapshots current user price from PricingService; lockedUntil = now+2h
  -> Existing unexpired item updates quantity preserving lock; expired item refreshes snapshot
Checkout -> POST /api/orders/checkout
  -> BEGIN transaction: revalidate locks/active/stock; decrement stock per listing;
     insert order(PENDING, deliversAt=now+delay) + items + unique mock keys; delete cart items;
     reset luck active time + purchased listings' pity; COMMIT
  -> MailService.send(order_confirmation with breakdown+keys) + outbox .eml
  -> RealtimeBus stock:updated -> socket catalog room
OrderScheduler sweep (1s poll, startup sweep) -> OrderService.deliverDueOrders
  -> mark PENDING due orders DELIVERED + deliveredAt; RealtimeBus order:updated -> user + vendor rooms
  -> Angular orders pages update countdown/status; keys revealed on delivery
Failure (expired lock/out of stock/inactive) -> ROLLBACK, 409 error, no partial changes
```

### Vendor image upload (implemented M3; realtime emission deferred to M6)
```text
Vendor form file -> multipart POST /api/vendor/shop/logo or /listings/:id/cover
  -> multer memory storage + MIME/size validation (JPEG/PNG/WebP, ≤2MB) + error mapping
  -> StorageService.saveImage -> LocalStorageAdapter writes uploads/<folder>/<random>.<ext>
  -> repository updates logo_url/cover_image_url, best-effort deletes old file
  -> static GET /uploads/<folder>/<file> serves image
  -> [M6] RealtimeService emits shop:updated/listing:updated to catalog room
```

### Catalog queries (implemented M3)
```text
GET /api/shops -> active shops sorted by name
GET /api/shops/:id -> active shop + its active listings (404 if inactive/missing)
GET /api/listings?search=&platform=&shopId= -> active listings in active shops with shop summary
GET /api/listings/:id -> active listing in active shop with shop summary
(Vendor/admin mutations currently do not emit socket events; M4 adds personalized price fields + M6 catalog realtime.)
```

## 11. Design patterns used (for Q&A / mental model)

- **Layered architecture** (routes/controllers/services/repositories) and **Repository** pattern over SQLite.
- **Dependency Injection** manually via constructors/factories; Angular DI + `inject()`.
- **Strategy + Adapter**: `RandomSource` (crypto/uniform vs seeded in tests), `StorageService`/`LocalStorageAdapter`, `MailService`/outbox vs optional SMTP.
- **Observer/Pub-Sub**: RxJS/Angular signals + Socket.IO realtime events.
- **State machine** for order lifecycle (`PENDING -> DELIVERED`, `CANCELLED`).
- **Factory**: mock key generator, price quote/cart snapshot creation, email template builders.
- **Guard/Interceptor**: Angular route guards & HTTP interceptor; Express auth/role/approval middleware.
- **Facade**: Angular feature services expose simplified APIs to components.

## 12. Update checklist for this file

When adding code, update:
- file tree,
- new/changed interfaces/contracts in this file,
- schema/ER changes,
- new realtime events or routes,
- any new sequence diagram needed for tricky flows.
