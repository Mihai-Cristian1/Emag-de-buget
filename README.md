# The One Stop Shop

A local-first game-key store web application where customers buy game keys for Steam, Epic Games, and other platforms from multiple vendors, with a unique **gacha-style personalized pricing** mechanic.

## Overview

The One Stop Shop lets customers browse shops and game listings, see a personalized price for each product, manage a cross-shop cart with locked prices, check out with a mock payment, receive mock game keys by email, and track orders in real time. Vendors manage their shop, stock, and listings after administrator approval. Administrators manage accounts, vendor approvals, and shops.

### Personalized randomized pricing

- Price = vendor base price + static tax (19%) + randomized profit margin.
- Profit margin ranges from **-20% to +50%** of the base price.
- Prices are calculated per user per product and refresh automatically while the user is active in the app.
- Spending time actively in the app increases the user's **luck**, shifting prices toward cheaper outcomes, including negative margins.
- A **pity system** guarantees a negative-margin roll after enough consecutive unfavorable rolls; pity resets after a purchase or after 5 days without accessing the app.
- Adding an item to the cart locks its price for **2 hours**.

## Features

- Email/username + password accounts with Customer, Vendor, and Admin roles.
- Vendor accounts require administrator approval before managing a shop.
- Vendor shop and listing management with image uploads (shop logos and game covers).
- Searchable, filterable catalog of game-key listings across shops.
- Live personalized price breakdown with luck and pity indicators.
- Cross-shop shopping cart with price-lock countdowns.
- Mock checkout, mock generated game keys, order history, and pending-order delivery countdown.
- Real-time updates for prices, stock, orders, and vendor/admin changes.
- Email notifications for registration and order confirmation, captured in a local offline outbox and admin dev mailbox.
- Admin account management table, vendor approval, and shop management.

## Tech stack

- **Frontend:** Angular 22 (standalone components, signals, typed reactive forms) with Angular Material dark theme.
- **Backend:** Node.js + TypeScript + Express 5.
- **Database:** SQLite via `better-sqlite3` (single local file).
- **Real-time:** Socket.IO.
- **Images:** Local filesystem storage behind a storage service abstraction.
- **Email:** Local outbox (SQLite + `.eml` files); no external mail server required (an SMTP adapter is a possible future extension).
- **Money:** Euro (EUR), stored as integer cents.
- **Real-time pricing:** Personalized price rolls refresh every 60 seconds for connected users and are pushed live with Socket.IO; visible-tab heartbeats accumulate luck toward better margins.
- **No Docker or cloud services required.** Runtime is offline after dependencies are installed.

## Project structure

```text
frontend/   Angular web application (Angular Material dark theme, dev proxy to backend)
backend/    Express + TypeScript API, SQLite schema/migrations, local uploads, mail outbox
```

## Prerequisites

- Node.js 22+ and npm 10+.

## Getting started

Install dependencies once for each package:

```bash
cd backend && npm install
cd ../frontend && npm install
```

Start the backend in one terminal:

```bash
cd backend
cp .env.example .env   # optional; defaults work without a .env file
npm run seed           # creates the default local admin account (idempotent)
npm run seed:demo      # optional: adds demo vendors, customer, shops, listings, and cover images
npm run dev            # http://127.0.0.1:3000
```

### Local demo accounts

After `npm run seed` (admin) or `npm run seed:demo` (everything below), the following local accounts are available. All passwords are local demo values only.

| Username | Email | Password | Role / status |
|---|---|---|---|
| `admin` | `admin@onestopshop.local` | `Admin123!` | Admin (approved) |
| `demo_customer` | `customer@onestopshop.local` | `Customer123!` | Customer (approved) |
| `pixel_haven` | `pixel@onestopshop.local` | `Vendor123!` | Vendor (approved, Pixel Haven shop) |
| `quest_market` | `quest@onestopshop.local` | `Vendor123!` | Vendor (approved, Quest Market shop) |
| `pending_vendor` | `pending@onestopshop.local` | `Vendor123!` | Vendor (pending approval) |

`npm run seed:demo` is idempotent and creates two demo shops with six listings and generated local cover/logo images. Override the seeded admin via `SEED_ADMIN_USERNAME`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD` before running `npm run seed`. Customers can self-register; vendor registrations wait for admin approval. Approved vendors can open the **Vendor** page from the toolbar to create their shop, listings, and view their orders; administrators can manage accounts at **Accounts**, shops at **Shops**, and inspect sent emails at **Mailbox**. Uploaded logos/covers are limited to JPEG/PNG/WebP up to 2 MB and stored locally under `backend/uploads/`.

Start the frontend in another terminal:

```bash
cd frontend
npm start              # http://localhost:4200
```

The Angular dev server proxies `/api`, `/uploads`, and `/socket.io` to `http://localhost:3000`. Open `http://localhost:4200` in the browser; the home page checks `GET /api/health` and shows the backend status.

Runtime files (SQLite database, uploaded images, and email outbox) are created automatically under `backend/` and are ignored by git.

## Useful commands

Backend (`backend/`):

```bash
npm run dev        # development server with reload (tsx watch)
npm run build      # compile TypeScript to dist/
npm start          # run compiled server
npm run seed       # create default admin (idempotent)
npm run seed:demo  # create admin + demo users/shops/listings/images (idempotent)
npm test           # unit tests (Vitest)
npm run typecheck  # TypeScript strict typecheck
npm run lint       # ESLint
```

Frontend (`frontend/`):

```bash
npm start          # Angular dev server with API proxy
npm run build      # production build
npm test           # unit tests (Vitest via Angular CLI, single run)
npm run lint       # ESLint (TypeScript + templates)
npm run typecheck  # TypeScript strict typecheck
```

## Backend configuration

All variables are optional for local development and documented in `backend/.env.example`:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | API port |
| `HOST` | `127.0.0.1` | API bind host |
| `FRONTEND_ORIGIN` | `http://localhost:4200` | CORS/Socket.IO origin |
| `DATABASE_PATH` | `data/app.db` | SQLite file (relative to `backend/`) |
| `UPLOAD_DIR` | `uploads` | Local image storage directory |
| `MAIL_OUTBOX_DIR` | `mail-outbox` | Local `.eml` outbox directory |
| `JWT_SECRET` | local dev value | JWT signing secret (replace locally) |
| `SEED_ADMIN_USERNAME` | `admin` | Default seeded admin username |
| `SEED_ADMIN_EMAIL` | `admin@onestopshop.local` | Default seeded admin email |
| `SEED_ADMIN_PASSWORD` | `Admin123!` | Default seeded admin password (local demo only) |
| `ENABLE_DEV_MAILBOX` | `true` | Enables admin dev mailbox endpoint |
| `ORDER_DELIVERY_DELAY_SECONDS` | `60` | Pending-to-delivered order countdown |
| `MAX_UPLOAD_BYTES` | `2097152` | Maximum image upload size (2 MB) |

## Current status

All milestones (M0–M7) are complete. The full demo flow works offline: customers browse personalized live-priced listings, add items from multiple shops to a cart with 2-hour price locks, check out with mock payment, receive mock keys and a confirmation email, and track pending orders that become delivered live over Socket.IO. Admins manage accounts (approve/reject vendors, edit/deactivate/delete users with self/admin protections), manage shops, and view sent emails in the dev mailbox. Vendors manage shops/listings/covers and see orders containing their shop items. All changes broadcast real-time catalog/account/stock/order events. Demo seed data and accounts are listed above.

Verification completed locally: backend typecheck/lint/tests (66 tests across 16 files)/build; frontend typecheck/lint/tests (19 tests across 7 files)/build; runtime smoke through the Angular dev proxy covering login, catalog, cart, checkout, order creation, admin users, and dev mailbox. Backend tests cover health, migrations, storage, mail, auth/roles, heartbeat/luck resets, seeding/demo seed, shop/listing/catalog/admin/media flows, pricing engine/service/API, cart locks, transactional checkout/rollback, email confirmation, order delivery/scheduler, admin account management, dev mailbox APIs, and Socket.IO realtime price/stock/order/catalog/account events. Frontend tests cover the shell, health card, auth service, route guards, catalog pricing, countdown helpers, and cart service.
