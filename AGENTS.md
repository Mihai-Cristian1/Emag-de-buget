# AGENTS.md — The One Stop Shop

Operational guide for every agent or developer working on this repository. Read this file, `SPEC.md`, `PROGRESS.md`, and `MENTAL_MAP.md` before making changes.

## Project overview

**The One Stop Shop** is a university Software System Design project: a local-first game-key store web application where customers buy game keys for Steam, Epic Games, and other platforms from multiple vendors.

Its distinguishing feature is a **gacha-style personalized pricing engine**:

- Price = vendor base price + static tax + randomized profit margin.
- The margin ranges from **-20% to +50%** of the base price.
- Each user sees personalized prices per product, refreshed automatically over time.
- Active time spent in the app increases the user's **luck**, shifting the margin distribution toward cheaper (including negative-margin) prices.
- A **pity system** guarantees a negative-margin roll after enough consecutive unfavorable rolls.
- Prices can be locked in the cart for a limited time (2 hours).

The project is intentionally scoped for a local demo. It is **not** a commercial product.

## Source of truth

When documents conflict, resolve in this order:

1. `REQUIREMENTS.md` — course requirements (read-only, never modify).
2. `DOCS-GENERAL.md` — phase-one concept document (read-only, never modify).
3. `SPEC.md` — concrete architecture, behavior, contracts, milestones, and definitions of done.
4. `AGENTS.md` — working rules and conventions.
5. `PROGRESS.md` / `MENTAL_MAP.md` — current status and living architecture notes.

If an implementation decision changes behavior specified in `SPEC.md`, update `SPEC.md` in the same change and record it in the decision log of `PROGRESS.md`.

## Fixed technical decisions

| Area | Decision |
|---|---|
| Frontend | Angular (latest stable CLI), standalone components, signals, typed reactive forms, Angular Material dark theme |
| Backend | Node.js + TypeScript + Express |
| Database | SQLite via `better-sqlite3`, single local database file |
| Real-time | Socket.IO (price updates, stock, orders, vendor/admin edits) |
| Media storage | Local filesystem behind a `StorageService` abstraction (`backend/uploads/`) |
| Email | Local outbox persisted in SQLite + `.eml` files, viewable in an admin dev mailbox; optional SMTP adapter via env |
| Auth | Email/username + password, JWT, `bcryptjs`; no OAuth |
| Money | Integer euro cents (`*_cents`), EUR only |
| Tax | Hard-coded `TAX_RATE = 0.19` (19%) in a central config |
| Tests | Unit tests (pricing engine, auth/roles, order logic, services); no E2E requirement |
| Deployment | Local demo only; no Docker, no cloud services required |
| Locale | English UI, EUR currency |

## Non-goals

Do **not** implement or add scope for:

- Real payment processing, real card data, or real invoices.
- Real game-key vendor APIs or real game keys (keys are mock generated codes).
- Social login / OAuth providers (email + password satisfies the requirement).
- Deployment, hosting, Docker, cloud databases, or external BaaS.
- Audio/video storage or media processing (images only).
- Mobile apps, microservices, SSR/SEO work, or internationalization.
- Presentation slides, team member ownership, or demo scripts (user handles presentation).
- E2E/browser test suites unless explicitly requested later.
- Editing `REQUIREMENTS.md` or `DOCS-GENERAL.md`.

## Git rules

- **Never push, fetch, pull, or modify remotes.** The `origin` remote is the user's responsibility and may contain an invalid/private credential. Work and commit **locally only**.
- Commit in small, coherent chunks using Conventional Commits, e.g.:
  - `docs: bootstrap project context`
  - `feat(auth): add registration and login`
  - `fix(pricing): clamp final price to minimum one cent`
- Never commit secrets, `.env` files, database files, uploaded media, or build artifacts. Use `.env.example` for documented variables.
- Never rewrite history or force-reset branches that contain user work.
- Preserve unrelated user changes; inspect `git status` before staging and stage explicit paths.

## Repository layout (target)

```text
/
├── AGENTS.md
├── SPEC.md
├── PROGRESS.md
├── MENTAL_MAP.md
├── README.md
├── REQUIREMENTS.md          (read-only)
├── DOCS-GENERAL.md          (read-only)
├── frontend/                (Angular app — created in M1)
└── backend/                 (Express + SQLite API — created in M1)
    ├── src/
    │   ├── config/          (env, pricing constants)
    │   ├── db/              (connection, migrations, seed)
    │   ├── middlewares/     (auth, roles, validation, errors)
    │   ├── routes/          (Express routers)
    │   ├── controllers/     (HTTP handlers)
    │   ├── services/        (business logic)
    │   ├── repositories/    (SQLite queries)
    │   ├── realtime/        (Socket.IO gateway)
    │   ├── storage/         (StorageService + local adapter)
    │   ├── mail/            (MailService + outbox/SMTP adapters)
    │   └── utils/
    ├── data/                (SQLite file, gitignored)
    ├── uploads/             (uploaded images, gitignored)
    ├── mail-outbox/         (generated .eml files, gitignored)
    └── tests/
```

## Workflow for agents

### Before starting a task

1. Read `SPEC.md` sections relevant to the current milestone.
2. Read `PROGRESS.md` to confirm the current milestone and active caveats.
3. Read the relevant parts of `MENTAL_MAP.md` and the existing code.
4. Implement only work that belongs to the active milestone; propose scope changes to the user instead of silently expanding.

### While working

- Keep the server authoritative for prices, roles, stock, locks, and order transitions.
- Use integer cents for all money calculations and storage.
- Validate every external input on the backend with `zod` (or equivalent explicit validation).
- Enforce authorization roles on the backend; Angular guards are usability only.
- Use SQLite transactions for checkout/stock/key assignment.
- Keep pricing constants in one module so tests and UI documentation stay consistent.
- Update `MENTAL_MAP.md` whenever files, contracts, events, or schemas change.

### Definition of done (every task)

- [ ] Code implements the milestone acceptance criteria.
- [ ] Relevant unit tests added or updated and passing.
- [ ] Lint/typecheck/build commands for touched packages pass.
- [ ] Security checks respected: role checks, validation, no client-trusted prices, no secrets committed.
- [ ] `PROGRESS.md` updated (milestone checklist, bugs/caveats, decisions).
- [ ] `MENTAL_MAP.md` updated for structural/contract changes.
- [ ] Local commit created; nothing pushed.

## Coding conventions

### General

- TypeScript strict mode everywhere; avoid `any` (use explicit types/`unknown` + narrowing).
- Use clear domain names: `Listing` (a shop's game-key offer), not ambiguous `Product`/`Item`.
- Store timestamps as ISO-8601 UTC strings; the frontend formats local time.
- Money fields end in `Cents`; never store/display floating-point euro values in DB/API.
- API JSON uses camelCase; SQLite columns use snake_case; map explicitly in repositories.
- Prefer small modules with explicit exports. No dead code or commented-out blocks.

### Backend (Express + TypeScript)

- Layering: `routes` → `controllers` → `services` → `repositories` → SQLite. Controllers stay thin; business rules live in services.
- Dependency injection by constructor/parameters for testability, especially `RandomSource`, clock, pricing config, storage and mail adapters.
- Standard error envelope: `{ "error": { "code": "STRING_CODE", "message": "Human readable", "details": ... } }`.
- Auth middleware verifies `Authorization: Bearer <jwt>`; role middleware enforces `CUSTOMER`, `VENDOR`, `ADMIN`; vendor routes also require `approvalStatus === 'APPROVED'`.
- Never accept prices, totals, margin, role, or approval status from client requests.
- Seed/bootstrap code only creates the initial admin and demo data; never allow self-registration as admin.
- Unit tests use an in-memory/temporary SQLite database and a deterministic injected RNG.

### Frontend (Angular)

- Standalone components, `inject()` over constructor DI, signals for local/shared state, RxJS only where appropriate (HTTP, socket streams).
- Feature folders under `frontend/src/app/features/`; shared UI in `shared/`; auth/API/socket/guards in `core/`.
- Typed reactive forms; every API call goes through a typed Angular service; no direct `fetch` in components.
- Never calculate final prices or margins in the frontend; render the server-provided breakdown.
- Use Angular Material components with a dark theme; loading, empty, and error states for every data view.
- Implement HTTP JWT interceptor, auth guard, role guard, and socket lifecycle cleanup.

### API conventions

- Base path: `/api`. JSON request/response bodies.
- Success: appropriate `2xx` with resource/object. Validation errors: `400`; unauthenticated: `401`; forbidden/role/pending approval: `403`; missing: `404`; conflicts (expired price lock, out of stock, duplicate email): `409`.
- Pagination/filtering not required unless specified in `SPEC.md`.
- Socket.IO event names and payloads are listed in `SPEC.md` and mirrored in shared frontend types.

### Testing

- Pricing engine must be fully deterministic when given a seeded RNG; test luck interpolation, tier boundaries, pity trigger/reset, negative margins, rounding, 5-day reset, and purchase reset.
- Auth tests cover registration roles, duplicate email/username, login failure, vendor pending restrictions, admin-only endpoints.
- Order tests cover multi-shop checkout, expired lock rejection, stock decrement, key generation, order transition to delivered.
- Run commands will be documented in `README.md` once M1 exists.

## Guardrails for agents

- Do not install Docker, external services, or paid dependencies.
- Do not add dependencies casually; prefer small, well-maintained packages already suited to the stack (`express`, `better-sqlite3`, `socket.io`, `bcryptjs`, `jsonwebtoken`, `multer`, `zod`, `nodemailer` optional).
- Do not modify files outside this repository or touch git remotes.
- If a required tool or dependency is missing (e.g., package downloads fail), stop and tell the user exactly what is needed.
- Keep the app runnable offline after dependencies are installed: SQLite file, local uploads, local outbox, no runtime internet calls.
