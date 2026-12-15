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

- **Frontend:** Angular (standalone components, signals, typed reactive forms) with Angular Material dark theme.
- **Backend:** Node.js + TypeScript + Express.
- **Database:** SQLite via `better-sqlite3` (single local file).
- **Real-time:** Socket.IO.
- **Images:** Local filesystem storage behind a storage service abstraction.
- **Email:** Local outbox (SQLite + `.eml` files) with an optional SMTP adapter configured through environment variables.
- **Money:** Euro (EUR), stored as integer cents.
- **No Docker or cloud services required.** Runtime is offline after dependencies are installed.

## Project structure

```text
frontend/   Angular web application
backend/    Express + TypeScript API, SQLite database, uploads, mail outbox
```

## Current status

The project is in its foundation phase. The application scaffolding and setup commands will be added here as soon as the frontend and backend are created.

## Prerequisites

- Node.js 22+ and npm 10+.

## Getting started

Run instructions, default seeded accounts, and environment configuration will be documented here once the application scaffold is in place.
