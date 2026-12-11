# Online Book Store

A full-stack online bookstore built with **Django REST Framework** and **React**, rebuilt from an
ASP.NET Core MVC application. Customers can browse a seeded catalog, manage a cart, place orders
with cash-on-delivery or a recorded online-payment option, and review their order history.
Administrators can manage books, covers, genres, stock, orders, payment status, and a top-selling
report.

> **Project status:** portfolio / learning project. It is **not deployed** and there is **no live
> payment gateway integration**. "Online" is currently only a recorded payment method; an
> administrator marks an order paid manually after receiving payment out of band.

---

## Table of contents

1. [Overview](#1-overview)
2. [Problem statement](#2-problem-statement)
3. [Objectives](#3-objectives)
4. [Key features](#4-key-features)
5. [Tech stack](#5-tech-stack)
6. [Architecture overview](#6-architecture-overview)
7. [Folder structure](#7-folder-structure)
8. [Database overview](#8-database-overview)
9. [Authentication and security](#9-authentication-and-security)
10. [API overview](#10-api-overview)
11. [Installation and setup](#11-installation-and-setup)
12. [Environment configuration](#12-environment-configuration)
13. [Database initialization and seed data](#13-database-initialization-and-seed-data)
14. [Running the application](#14-running-the-application)
15. [Testing](#15-testing)
16. [Screenshots](#16-screenshots)
17. [Limitations](#17-limitations)
18. [Future enhancements](#18-future-enhancements)
19. [Documentation index](#19-documentation-index)
20. [Author](#20-author)

---

## 1. Overview

Online Book Store is a two-tier application:

- **Backend** — Django 5 + Django REST Framework serving a versioned JSON API under `/api/v1/`,
  backed by MySQL 8. The domain is split into small apps: accounts, genres, books, cart, orders,
  inventory, reports, and a shared core app.
- **Frontend** — a React 19 single-page application built with Vite and Tailwind CSS. It provides
  the public storefront, customer account/order pages, and an admin area.

The project preserves the original ASP.NET Core functionality (catalog, cart, checkout, order
administration, stock management, top-selling report) while correcting data-integrity and security
defects from the legacy implementation. Those decisions are recorded in
[MIGRATION_PLAN.md](MIGRATION_PLAN.md).

Money is stored as `DECIMAL(10,2)` and displayed in **INR**. Order history is immutable: book
title, author, and unit price are snapshotted into each order line.

## 2. Problem statement

The original application was a server-rendered ASP.NET Core MVC store backed by SQL Server. It had
several weaknesses that made it unsuitable as a portfolio-grade reference:

- catalog deletes cascaded and could destroy order history;
- stock was checked only in the UI, so concurrent checkouts could oversell;
- order status could move from any state to any other, with no business rules;
- payment status was toggled by a state-changing **GET** request;
- the report endpoint was publicly accessible;
- no automated tests existed, and credentials were embedded in configuration.

This rebuild reimplements the useful business behaviour on a modern Python/JavaScript stack while
fixing those issues at the API layer, where the server — not the UI — is authoritative.

## 3. Objectives

- Provide a browsable, searchable, paginated catalog with genres, prices, covers, and live stock.
- Enforce authentication, cart, stock, checkout, and admin rules **server-side**.
- Keep order history reliable through snapshots, `PROTECT` foreign keys, and atomic transactions.
- Model a realistic order lifecycle (Pending → Shipped → Delivered → Returned → Refund, plus
  cancellation) with exactly-once stock restocking.
- Offer a usable admin experience for books, covers, genres, orders, payment marking, inventory,
  and sales reporting.
- Keep secrets out of source control and document how to run the project locally.

## 4. Key features

### Customer features

| Feature | Description |
|---|---|
| Registration and login | Email + password accounts; new accounts get the `CUSTOMER` role. |
| Secure sessions | Short-lived access JWT held in memory; refresh token in an HttpOnly cookie with CSRF protection. |
| Browse books and genres | Home page highlights books; catalog lists active books with genre filters. |
| Search, filter, sort, paginate | Case-insensitive search over title/author, genre filter, in-stock filter, allow-listed ordering, 12 items per page (max 50). |
| Book details and stock | Detail page shows genre, price, cover, and current available quantity. |
| Shopping cart | Add, increment, set quantity, remove, clear; per-user cart; quantity limits and stock validation. |
| Checkout | Delivery details + payment method (COD or Online). One atomic transaction creates the order, snapshots lines, decrements stock, and clears the cart. |
| Order history and details | Paginated personal order list and a detail view with status, totals, items, and shipping information. |
| Profile and password | Update name/phone and change password; email is immutable in this MVP. |

### Admin features

| Feature | Description |
|---|---|
| Book management | List active and archived books, create, edit, and archive books. |
| Cover uploads | JPG/JPEG/PNG/WEBP up to 1 MB, Pillow-validated, EXIF-stripped, stored with server-generated filenames. |
| Genre management | Create, rename, and delete genres; deletion is refused with `409` when books still reference the genre. |
| Order management | Filter/search orders, inspect details, change status through the allowed transition map, restock exactly once on cancellation/return/refund. |
| Payment status | Explicitly mark an order paid or unpaid; pays no gateway calls — it records manual reconciliation. |
| Inventory | Search stock, view virtual zero for books without a stock row, and set absolute quantities. |
| Top-selling report | Paid orders only, excluding Cancelled/Returned/Refund, over a date range, default top 5. |
| Admin dashboard | Static landing page with links to the admin sections (no revenue/KPI widgets in the MVP). |

## 5. Tech stack

### Backend

| Area | Technology |
|---|---|
| Language | Python 3.12+ (verified with 3.13) |
| Framework | Django 5.2, Django REST Framework 3.18 |
| Authentication | SimpleJWT (access + rotating refresh, blacklist) |
| Database | MySQL 8.x (InnoDB, `utf8mb4`) via `mysqlclient` |
| API schema | drf-spectacular (Swagger UI in debug mode) |
| Configuration | django-environ, split settings (`base`, `dev`, `prod`) |
| Security | Argon2id password hashing, CORS/CSRF configuration, scoped throttling |
| Images | Pillow validation and re-encoding |
| Tooling | pytest, Ruff, pip-audit |

### Frontend

| Area | Technology |
|---|---|
| Language | JavaScript (ES modules) |
| UI library | React 19 |
| Build tool | Vite 8 |
| Styling | Tailwind CSS 3.4 |
| Routing | react-router-dom 7 |
| HTTP | axios (single Axios client with interceptors) |
| Tests | Vitest 5 + Testing Library (jsdom) |
| Linting | ESLint |

### Local environment

Windows 10/11 is the documented development environment. No Docker or cloud deployment is included.

## 6. Architecture overview

```mermaid
flowchart LR
    B[Browser<br/>React SPA] -->|"/api/* via Vite proxy"| V[Vite dev server :5173]
    V -->|proxy| D[Django + DRF :8000]
    D --> DB[(MySQL 8<br/>onlinebookstore)]
    D --> M[Local media<br/>backend/media/books]
    D -->|JWT access in memory<br/>refresh HttpOnly cookie| B
```

**Request flow.** The SPA calls `/api/v1/...` through the Vite dev proxy. Axios attaches the
in-memory access token as `Authorization: Bearer ...`, retries once after a successful refresh on
`401`, and sends `X-CSRFToken` on refresh/logout. DRF resolves the view, applies role permissions
and scoped throttles, executes service-layer business logic, and returns JSON (or the structured
error envelope).

**Backend modules.** Each app owns its models, serializers, views, URLs, and tests. Cross-app rules
live in service functions — for example `apps/orders/services.py` owns checkout, status
transitions, restocking, and payment updates, while `apps/cart/services.py` owns locking and
quantity rules. `apps/core` provides shared pagination, permissions, error handling, throttling,
auditing, image validation, and the health endpoint.

**Frontend layers.** `src/api` contains the Axios client; `src/services` is the API boundary per
domain; `src/context` holds authentication, cart, and toast state; `src/routes` and `src/layouts`
handle navigation and role guards; `src/pages` contains public, customer, and admin screens.

**Checkout transaction.** The server locks the cart row, validates each line (active book, stock
sufficient), locks stock rows in ascending book-id order to avoid deadlocks, creates the order and
line snapshots, decrements stock, and deletes the cart — all in one `transaction.atomic()` block.
A shortage returns `409` with per-book availability and rolls everything back.

**Order lifecycle.**

```
PENDING ──► SHIPPED ──► DELIVERED ──► RETURNED ──► REFUND
   │            │            │
   └──► CANCELLED            └──► RETURNED
```

Cancelled, Returned, and Refund trigger a stock restore guarded by `restocked_at`, so stock is
returned exactly once. Cancelled and Refund are terminal.

**Authentication flow.** Login/register return an access token (15 minutes) and set a refresh token
(7 days) as an HttpOnly, SameSite=Lax cookie scoped to `/api/v1/auth/`. Refresh rotates the cookie
and blacklists the old token; reuse of a rotated token revokes the user's refresh-token family.
Logout and password changes blacklist outstanding tokens.

## 7. Folder structure

```text
OnlineBookStore/
├── README.md
├── API_PLAN.md
├── PROJECT_ARCHITECTURE.md
├── DATABASE_DESIGN.md
├── MIGRATION_PLAN.md
├── DEVELOPMENT_PROGRESS.md
├── backend/
│   ├── manage.py
│   ├── pytest.ini
│   ├── pyproject.toml                  # Ruff configuration
│   ├── .env.example
│   ├── requirements/
│   │   ├── base.txt
│   │   └── dev.txt
│   ├── config/
│   │   ├── urls.py                     # /admin/, /api/v1/, debug-only schema/docs
│   │   ├── wsgi.py / asgi.py
│   │   └── settings/                    # base.py, dev.py, prod.py
│   ├── apps/
│   │   ├── accounts/                    # custom User, auth API, create_admin command
│   │   ├── genres/                      # genre model + public/admin APIs
│   │   ├── books/                       # catalog, admin book/covers, tests
│   │   ├── cart/                        # cart models, services, C1–C5 APIs
│   │   ├── orders/                      # orders, checkout/status/payment services
│   │   ├── inventory/                   # stock model + S1–S3 APIs
│   │   ├── reports/                     # top-selling report service/API
│   │   └── core/                        # shared code + seed/demo commands
│   ├── demo_assets/covers/              # optional demo cover files
│   └── media/books/                     # local uploaded covers (git-ignored)
└── frontend/
    ├── package.json
    ├── vite.config.js                   # :5173, /api proxy, Vitest setup
    ├── .env.example
    ├── public/
    └── src/
        ├── api/                         # Axios client + interceptors
        ├── services/                    # auth, book, genre, cart, checkout, order, admin*, inventory, report, health
        ├── context/                     # Auth, Cart, Toast providers
        ├── layouts/                     # Store, Auth, Admin layouts
        ├── pages/                       # public, customer, admin pages (+ tests)
        ├── components/                  # store components (cards, filters, pagination, cover, ...)
        ├── routes/                      # AppRoutes, ProtectedRoute, AdminRoute
        └── utils/                       # INR/date formatting, API errors, cover validation, transitions
```

## 8. Database overview

MySQL 8 is accessed only through the Django ORM. Tables use Django's default `app_model` naming.
The design reference, including column-level mapping from the original SQL Server schema, is
[DATABASE_DESIGN.md](DATABASE_DESIGN.md).

| Table | Purpose | Key relationships and rules |
|---|---|---|
| `accounts_user` | Custom user with email login and role `ADMIN` / `CUSTOMER` | Email unique and normalized to lower case; Argon2id hash |
| `genres_genre` | Book genre | Unique name (≤40 chars) |
| `books_book` | Catalog book | FK → genre (`PROTECT`); price `DECIMAL(10,2)` with non-negative check; `is_active` archive flag; cover stored under `media/books/` |
| `inventory_stock` | Stock per book | One-to-one → book (`PROTECT`); quantity ≥ 0; a missing row is treated as zero |
| `cart_cart` | One shopping cart per user | One-to-one → user (`CASCADE`) |
| `cart_cartitem` | Cart line | FK → cart (`CASCADE`), FK → book (`CASCADE`); unique `(cart, book)`; quantity 1–99; `unit_price` snapshot |
| `orders_orderstatus` | Status catalog: PENDING, SHIPPED, DELIVERED, CANCELLED, RETURNED, REFUND | Seeded by a data migration |
| `orders_order` | Customer order | FK → user (`PROTECT`), FK → status (`PROTECT`); unique order number `ORD-YYYYMMDD-NNNNNN`; customer/shipping fields; `payment_method` COD/ONLINE; `is_paid`, `paid_at`, `restocked_at` |
| `orders_orderitem` | Order line snapshot | FK → order (`CASCADE`), FK → book (`PROTECT`); unique `(order, book)`; stores `book_title`, `book_author`, `unit_price`, quantity |

**Historical snapshots.** `orders_orderitem` deliberately duplicates title, author, and price at
purchase time, so later catalog edits do not rewrite history. Books are archived instead of hard
deleted, and `PROTECT` prevents deleting books or genres that are still referenced.

**Cart → checkout → order.** A cart line records the price at the moment it is added; checkout
copies that price and the current title/author into the order line, decrements `inventory_stock`,
and removes the cart. Admin book creation also creates a zero-quantity stock row, and restocking
recreates a missing stock row when returning items.

**Indexes and constraints.** Unique email, unique genre name, unique cart per user, unique cart
line per book, unique order line per book, unique order number, `(genre, title)` book index,
order indexes for user/date, paid/date, and status, plus database-level check constraints for
non-negative price and quantity.

## 9. Authentication and security

- **Access token** — JWT, 15 minutes, returned in the JSON response and kept only in React memory
  (never `localStorage` or `sessionStorage`).
- **Refresh token** — JWT, 7 days, delivered as the `refresh` cookie: `HttpOnly`, `SameSite=Lax`,
  `Path=/api/v1/auth/`, `Secure` in production. The API reads the refresh token from this cookie
  only; a JSON body token is not accepted.
- **CSRF** — login/register/refresh issue a readable `csrftoken` cookie. `refresh` and `logout`
  require `X-CSRFToken`; a missing or mismatched header returns `403`.
- **Rotation and revocation** — refreshing blacklists the previous token and rotates the cookie.
  Reuse of an already-rotated token revokes all outstanding refresh tokens for that user. Logout
  and password change also blacklist tokens.
- **Passwords** — 12–128 characters, common-password and similarity validators, Argon2id hashing.
  No email verification, SMTP, or password reset in the MVP.
- **Roles** — `ADMIN` and `CUSTOMER`; admin-only APIs enforce the admin role, while customer data
  is scoped to the authenticated owner (non-owner order reads return `404`).
- **Throttling** — authentication 10/min, login additionally 10/min per normalized-email hash,
  cart 60/min, checkout 60/min, admin writes 120/min, anonymous 100/min. Limit responses use `429`
  with the standard error envelope.
- **Upload security** — content-type/extension allow-list, Pillow format verification, 1 MB cap,
  6000 px per side, server-generated filenames, EXIF/metadata stripped by re-encoding. Replaced
  files are deleted only after the database update succeeds.
- **Error hygiene** — consistent `{ "detail", "code", "fields"? }` errors; unhandled errors
  return a generic `500` without stack traces.
- **Secrets** — loaded from `backend/.env` (git-ignored). No credentials or secret keys are
  committed to the repository.

## 10. API overview

Base URL: `http://127.0.0.1:8000/api/v1/` (trailing slashes required). All responses are JSON.
Lists use 12 items per page by default (`page_size` up to 50). Errors use the envelope
`{ "detail": "...", "code": "...", "fields": { ... } }`.

Access column: **Public** = no token; **Auth** = bearer access token required; **Admin** = bearer
token with the `ADMIN` role.

### 10.1 Authentication

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/auth/register/` | Public | Create a customer account; returns `{ user, access }` and sets refresh/CSRF cookies. |
| POST | `/auth/login/` | Public | Authenticate; returns `{ access, user }` and sets cookies. Generic `401` on failure. |
| POST | `/auth/refresh/` | Refresh cookie + CSRF | Rotate the refresh cookie and return `{ access }`. |
| POST | `/auth/logout/` | Auth + refresh cookie + CSRF | Blacklist the refresh token and clear the cookie; `204`. |
| GET | `/auth/me/` | Auth | Current profile: id, email, full name, phone, role, date joined. |
| PATCH | `/auth/profile/` | Auth | Update `full_name` / `phone_number`; email and role are immutable. |
| POST | `/auth/change-password/` | Auth | Requires `current_password`; updates the password and revokes sessions. |

Register body:

```json
{ "email": "jane@example.com", "password": "Str0ng-Passphrase", "full_name": "Jane Doe" }
```

Login body: `{ "email": "...", "password": "..." }`.

### 10.2 Books and genres (public)

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/genres/` | Public | List genres with `book_count` (active books only). |
| GET | `/books/` | Public | List active books. |
| GET | `/books/{id}/` | Public | Active book detail; archived or unknown → `404`. |

`GET /books/` query parameters: `search` (title or author contains), `genre` (genre id),
`in_stock` (`true/false`), `ordering` (`title`, `-title`, `price`, `-price`, `created_at`),
`page`, `page_size`. Each result includes `id`, `title`, `author`, `price` (string, 2 decimals),
`cover_image` (absolute URL or `null`), `genre`, `stock_quantity`, and `in_stock`.

### 10.3 Cart

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/cart/` | Auth | Current cart with lines, totals, and item count (virtual empty cart if none). |
| POST | `/cart/items/` | Auth | Add a book (`book_id`, optional `quantity`, default 1); increments an existing line. |
| PATCH | `/cart/items/{book_id}/` | Auth | Set an absolute line quantity (1–99, within stock). |
| DELETE | `/cart/items/{book_id}/` | Auth | Remove a line (idempotent; returns the updated cart). |
| DELETE | `/cart/` | Auth | Clear the cart. |

Quantity or stock violations return `409 insufficient_stock` with a `fields.quantity` message;
archived books cannot be added. Cart line prices are captured when a line is created and are not
silently rewritten.

### 10.4 Checkout and customer orders

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| POST | `/orders/` | Auth | Check out the current cart. |
| GET | `/orders/` | Auth | Paginated order history, newest first. |
| GET | `/orders/{id}/` | Owner or Admin | Order detail with line snapshots; non-owner → `404`. |

Checkout body:

```json
{
  "customer_name": "Jane Doe",
  "customer_email": "jane@example.com",
  "customer_phone": "9876543210",
  "shipping_address": "12 Main Street, Springfield",
  "payment_method": "COD"
}
```

`payment_method` is `COD` or `ONLINE`. Orders are always created as `PENDING` and unpaid; totals
are computed server-side. Empty cart → `400 cart_empty`; missing stock → `409 insufficient_stock`
with per-book availability; a book archived after being added → `404 book_unavailable`.

### 10.5 Admin books and genres

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/admin/books/` | Admin | List active and archived books (`search`, `genre`, pagination). |
| POST | `/admin/books/` | Admin | Create a book (`multipart/form-data`; optional `cover_image`). |
| GET | `/admin/books/{id}/` | Admin | Full book detail for the edit form, including `is_active`. |
| PUT | `/admin/books/{id}/` | Admin | Full update; optional replacement cover. |
| DELETE | `/admin/books/{id}/` | Admin | Archive the book (idempotent; returns `{ "detail": "Book archived." }`). |
| POST | `/admin/genres/` | Admin | Create a genre (`name`). |
| PUT | `/admin/genres/{id}/` | Admin | Rename a genre. |
| DELETE | `/admin/genres/{id}/` | Admin | Delete a genre; `409 genre_in_use` if books reference it. |

Book write fields: `title` (≤200), `author` (≤150), `price` (0–99999999.99, 2 decimals), `genre`
(id), `cover_image` (optional file). Creating a book also creates a zero-quantity stock row.
There is no hard-delete endpoint for books.

### 10.6 Admin orders

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/admin/orders/` | Admin | Paginated all-orders list with filters. |
| GET | `/admin/orders/{id}/` | Admin | Order detail including `paid_at`, `restocked_at`, and items. |
| PATCH | `/admin/orders/{id}/status/` | Admin | Change status (`{ "status": "SHIPPED" }`), enforcing the transition map. |
| PATCH | `/admin/orders/{id}/payment/` | Admin | Set payment (`{ "is_paid": true }`); stamps/clears `paid_at`. |
| GET | `/admin/order-statuses/` | Admin | Status catalog (`id`, `name`, `code`, `sort_order`). |

List filters: `status` (code or id), `is_paid`, `search` (order number, customer name/email/phone),
`date_from`, `date_to` (inclusive UTC dates), `expand=items`. An invalid transition returns
`409 invalid_status_transition` with the allowed status codes.

### 10.7 Inventory

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/admin/stock/` | Admin | Stock list with `search`, `low_stock`, pagination. |
| GET | `/admin/stock/{book_id}/` | Admin | Stock for one book (virtual zero when no row exists). |
| PUT | `/admin/stock/{book_id}/` | Admin | Set absolute quantity (`0`–`1,000,000`); creates the row if absent. |

Stock rows include `book_id`, `title`, `author`, `quantity`, `updated_at`, and `exists`. Archived
books remain visible in inventory.

### 10.8 Reports

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/admin/reports/top-selling/` | Admin | Top-selling units over a date range. |

Parameters: `start_date` (default today−7), `end_date` (default today), `limit` (1–50, default 5).
Only paid orders count, and orders in Cancelled/Returned/Refund are excluded. The response contains
the resolved date range and results with `book_id`, `book_title`, `author`, `cover_image`, and
`units_sold`.

### Health and developer endpoints

| Method | Endpoint | Notes |
|---|---|---|
| GET | `/health/` | Public liveness/readiness check, including database status. |
| GET | `/api/docs` | Swagger UI, **debug mode only**. |
| GET | `/api/schema` | OpenAPI schema, **debug mode only**. |

Detailed per-endpoint contracts, throttles, and error codes are maintained in
[API_PLAN.md](API_PLAN.md).

## 11. Installation and setup

### Prerequisites

- Windows 10/11 (commands below use PowerShell)
- Python 3.12+ (verified with Python 3.13)
- MySQL 8.x running locally
- Node.js 20.19+ or 22.12+ (verified with Node 24)
- Git

### 11.1 Clone the repository

```powershell
git clone https://github.com/gulshan-1729/OnlineBookStore.git
cd OnlineBookStore
```

### 11.2 Backend

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements/dev.txt
Copy-Item .env.example .env
```

Edit `backend\.env` and set a long random `SECRET_KEY` plus your MySQL connection string. See
[Environment configuration](#12-environment-configuration).

Create the database and a dedicated MySQL user (run once, using your own strong password):

```sql
CREATE DATABASE onlinebookstore CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'bookstore_user'@'localhost' IDENTIFIED BY 'your-strong-password';
GRANT ALL PRIVILEGES ON onlinebookstore.* TO 'bookstore_user'@'localhost';
FLUSH PRIVILEGES;
```

If PowerShell blocks activation, use `.\.venv\Scripts\activate.bat` from Command Prompt or select
the interpreter in your editor.

### 11.3 Frontend

```powershell
cd frontend
npm install
```

The frontend needs no configuration for local development: `/api/v1` is the default and Vite
proxies `/api` to Django on port 8000. See `frontend/.env.example` for an override.

## 12. Environment configuration

Backend variables are read from `backend/.env` (copied from `backend/.env.example`). The real
`.env` is git-ignored; only placeholders are committed.

| Variable | Required | Purpose |
|---|---|---|
| `SECRET_KEY` | Yes | Django cryptographic signing key. Use a long random value. |
| `DEBUG` | Yes | `True` for local development. |
| `ALLOWED_HOSTS` | Yes | Comma-separated hosts, e.g. `localhost,127.0.0.1`. |
| `DATABASE_URL` | Yes | `mysql://USER:PASSWORD@HOST:PORT/DATABASE`. |
| `DB_CONN_MAX_AGE` | No | Persistent connection age in seconds (default 60). |
| `CORS_ALLOWED_ORIGINS` | Yes | Frontend origins allowed for cross-origin requests. |
| `CSRF_TRUSTED_ORIGINS` | Yes | Trusted origins for CSRF-protected requests. |
| `MEDIA_ROOT` | No | Override the local cover-image directory. |
| `LOG_LEVEL` | No | Application log level. |
| `REFRESH_COOKIE_SECURE` | No | Override refresh-cookie `Secure`; dev defaults to `False`, prod to `True`. |

Frontend:

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `/api/v1` | API base path; keep `/api/v1` to use the Vite proxy. |

> Never commit `.env` files, database passwords, JWT secrets, or tokens. Rotate any credential
> that was ever exposed.

## 13. Database initialization and seed data

From `backend\` with the virtual environment active:

```powershell
python manage.py migrate
python manage.py seed_catalog
python manage.py create_admin --email you@example.com
```

- `migrate` creates the schema and seeds the six order statuses through a data migration.
- `seed_catalog` is explicit and idempotent: it provisions **6 genres, 30 books, and 10 units of
  stock per book**. It never creates users, carts, or orders, and re-running it does not overwrite
  administrator edits. Use `--dry-run` to preview.
- `create_admin` prompts for the password at runtime; no default admin credentials exist.

Optional demo data helpers (safe and opt-in):

```powershell
python manage.py apply_demo_inr_prices --dry-run   # preview the INR demo price table
python manage.py apply_demo_inr_prices             # apply only to unmodified seeded books
python manage.py attach_demo_covers                # preview cover attachment
python manage.py attach_demo_covers --apply        # fill only books with no cover
```

`attach_demo_covers` reads images from `backend/demo_assets/covers/`. A fresh database plus the
seed command is the supported setup path; users, carts, and orders are not migrated from the
legacy system.

## 14. Running the application

Start the backend (terminal 1):

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python manage.py runserver
```

Start the frontend (terminal 2):

```powershell
cd frontend
npm run dev
```

Open:

| Surface | URL |
|---|---|
| Storefront | http://localhost:5173/ |
| Admin area | http://localhost:5173/admin (sign in with an administrator account) |
| API base | http://127.0.0.1:8000/api/v1/ |
| Health check | http://127.0.0.1:8000/api/v1/health/ |
| Swagger UI (debug) | http://127.0.0.1:8000/api/docs |
| Django admin | http://127.0.0.1:8000/admin/ |

To try the full flow: create a customer account, add books from the catalog, check out, then sign
in as an administrator to update the order status and mark it paid. The top-selling report only
counts paid orders.

**Production.** A `config/settings/prod.py` settings module exists, but this repository contains
**no deployment configuration or hosted environment**. Do not assume the application is deployed.

## 15. Testing

### Commands

| Layer | Command | Working directory |
|---|---|---|
| Backend tests | `pytest` | `backend\` |
| Backend lint | `ruff check .` | `backend\` |
| Frontend tests | `npm test` | `frontend\` |
| Frontend lint | `npm run lint` | `frontend\` |
| Frontend production build | `npm run build` | `frontend\` |

Backend tests require a configured dev database; they are not run as part of this documentation
pass.

### Previously recorded verification results

The results below are previously recorded verification evidence. Neither test suite was re-run
during this documentation task.

| Check | Result | Note |
|---|---|---|
| Frontend suite | **279/279 tests passed**, across **34 test files** | Previously recorded full run (storefront, cart, checkout, orders, admin books/genres/orders/inventory/reports, auth, cover-upload regressions). Not re-run during this documentation task. |
| Frontend lint | ESLint clean | Latest recorded run. |
| Frontend build | Production build succeeded | Latest recorded run (`dist/` output, JS ≈ 447 kB, CSS ≈ 21 kB before gzip). |
| Backend suite | **442 tests passed** in the Phase 15 verification on **2026-12-10** | Previously recorded verification result. Not re-run during this documentation task; MySQL and Django were not started. |
| Backend lint/checks | Ruff, `manage.py check`, `makemigrations --check` clean | Last recorded 2026-12-07. |

No CI pipeline or status badges are included, because no CI workflow is configured in this
repository.

## 16. Screenshots

Screenshots are not committed yet. To keep this section honest, no placeholder image files are
linked. Capture them locally after starting both servers and add them under `docs/screenshots/`:

| Screen | Suggested file | Suggested capture |
|---|---|---|
| Home page with featured books | `docs/screenshots/home.png` | Storefront landing page |
| Catalog with search/filter/pagination | `docs/screenshots/catalog.png` | Filtered catalog results |
| Book detail with stock | `docs/screenshots/book-detail.png` | A book with a cover and stock |
| Cart and checkout | `docs/screenshots/checkout.png` | Checkout with order summary |
| Customer order history/detail | `docs/screenshots/my-orders.png` | Orders list and one detail |
| Admin books with cover upload | `docs/screenshots/admin-books.png` | Book form with cover |
| Admin order management | `docs/screenshots/admin-orders.png` | Order detail with status/payment |
| Inventory | `docs/screenshots/admin-inventory.png` | Stock editing |
| Top-selling report | `docs/screenshots/admin-reports.png` | Populated report |

After adding files, reference them here with relative Markdown image links.

## 17. Limitations

- **Not deployed.** There is no hosted demo, CI/CD pipeline, container setup, or production
  database. Local Windows development is the only documented path.
- **No live payment gateway.** COD and Online are recorded payment methods only; "Online" orders
  are created unpaid and an administrator marks them paid manually.
- **No email features.** No SMTP, email verification, password reset, or notifications.
- **No sales dashboard.** The admin landing page is static; only the top-selling report exists.
- **Local media storage.** Covers are written to the local filesystem, not object storage.
- **Books are archived, never hard-deleted.** There is no permanent delete endpoint.
- **Single currency.** Prices are INR with two decimals; no multi-currency or tax/shipping engine.
- **No customer-side cancellation.** Status changes are admin operations.
- **No idempotency key for checkout.** Double submits are mitigated by cart locking and cart
  deletion, but a client-supplied idempotency key is not implemented.
- **No 2FA, social login, reviews, wishlists, or recommendations.**
- **Stock rows are optional at the database level.** Missing rows are treated as zero by read APIs
  and recreated on restock.

## 18. Future enhancements

- Integrate a payment gateway (for example Razorpay or Stripe) with webhook-driven payment status.
- Add a deployment target: container image, managed MySQL, object storage for covers, HTTPS, and
  environment-based secrets.
- Add CI (lint, tests, build) and a small end-to-end browser test suite.
- Implement email verification, password reset, and order notifications with a transactional email
  provider.
- Add an admin sales summary/dashboard, exportable reports, and date-range presets.
- Allow customers to cancel eligible orders and add return requests.
- Add product reviews/ratings, wishlists, and related-book recommendations.
- Introduce full-text search or a search service if the catalog grows.
- Add checkout idempotency keys and structured request IDs for tracing.
- Add accessibility and performance audits as routine checks.

## 19. Documentation index

| Document | Contents |
|---|---|
| [PROJECT_ARCHITECTURE.md](PROJECT_ARCHITECTURE.md) | Original-system analysis, defects, target architecture, and module responsibilities. |
| [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | Original schema, target Django models, relationships, constraints, and mapping. |
| [API_PLAN.md](API_PLAN.md) | Endpoint-by-endpoint contracts with permissions, throttles, error codes, and examples. |
| [MIGRATION_PLAN.md](MIGRATION_PLAN.md) | Migration strategy, business-rule parity, security plan, roadmap, and the approved D1–D16 decision record. |
| [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) | Phase-by-phase delivery history, verification evidence, seed contract, and change log. |

## 20. Author

**Gulshan**

- GitHub: [https://github.com/gulshan-1729](https://github.com/gulshan-1729)
- Repository: [https://github.com/gulshan-1729/OnlineBookStore](https://github.com/gulshan-1729/OnlineBookStore)

Built as a portfolio project to demonstrate full-stack development with Django REST Framework,
React, MySQL, API security, transactional business logic, and automated testing.

No open-source license file is currently included in this repository. Add a license before
distributing or reusing the code.
