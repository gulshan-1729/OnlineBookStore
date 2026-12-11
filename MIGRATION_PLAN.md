# MIGRATION_PLAN

**Status at time of writing:** Phase 1 (scaffold) and Phase 2 (data layer) implemented and verified; Phases 3–12 not started. The original C# project is untouched.
**Decision status:** **All decisions D1–D16 are finalized** — approved 2026-11-26; D8 confirmed, D9 not applicable. See §8 and §8.1. These decisions are unchanged by later delivery.
**Data policy:** Fresh MySQL database. Recreate the original genres, catalog, stock, and order statuses through an idempotent seed process. Do not migrate users, passwords, carts, or orders.
**Implementation status (2026-12-11):** Phases 3–10 were implemented and verified (see `DEVELOPMENT_PROGRESS.md` §4). Post-Phase-10 work delivered the customer cart/checkout/order pages, admin books/genres/orders pages, the admin book read API, and a multipart cover-upload fix. The application is **not deployed**; no payment gateway is integrated (`Online` remains a recorded payment method only, per §9).
**Purpose:** Move from ASP.NET Core MVC + EF Core + SQL Server to Django + DRF + MySQL + React while preserving verified behaviour and fixing identified security/data-integrity defects.

---

## 1. Guiding principles

1. **Never modify the original repository.** All new work lives in the new project workspace. Read-only reference only.
2. **Parity first, fixes second, and fixes are explicit.** Every intentional behaviour change is listed in §3.3 with its decision ID.
3. **No credential reuse.** Hardcoded admin/DB credentials from the original are not migrated; admins are provisioned at runtime.
4. **Server is authoritative.** All stock/price/permission rules are enforced in the API, never only in the UI.
5. **Immutable order history.** Price/name snapshots, `PROTECT` on catalog deletes.
6. **Nothing is declared done without a test and a manual walkthrough.**

---

## 2. Component mapping (original → target)

| Original C# component | Responsibility | Target Django / React component |
|---|---|---|
| `Program.cs` service registration and pipeline | DI wiring, middleware, routing | `config/settings/*`, `config/urls.py`, `config/api_router.py`, DRF settings |
| `ApplicationDbContext` | EF DbContext | Django models per app + `apps/core/models.py` |
| EF migrations (5) | Schema history | Django migrations per app; data migrations for statuses; seed command for catalog |
| `DbSeeder` | Roles, admin, 30 books, stock, statuses | `create_admin` management command, idempotent `seed_catalog` management command, statuses via data migration |
| `Asp.Net Identity` user/role tables | Authn/authz | `accounts.User` (role column) + SimpleJWT + DRF permissions |
| Identity UI pages (login/register/reset/2FA/manage) | Account flows (original) | MVP: React `LoginPage`, `RegisterPage`, `ProfilePage` + change password; API `/auth/*`. Reset, verification, 2FA, external logins, and data export excluded (D3, D7). |
| `Roles` enum | Role names | `User.Role` choices `ADMIN`/`CUSTOMER`; `IsAdminRole` permission |
| `HomeController.Index` | Public catalog + search + genre filter | `GET /books`, `GET /genres`; React `HomePage` with `SearchBar`, `GenreFilter`, `BookGrid`, `Pagination` |
| `HomeRepository` | Catalog query | `books` app queryset/filter (validated ordering, pagination) |
| `CartController` + `CartRepository` | Cart CRUD, checkout | `cart` app (`Cart`, `CartItem`, service) + `orders.services.checkout`; `CartPage`, `CartContext` |
| `CartRepository.DoCheckout` | Atomic order creation | `orders/services/checkout.py` with `transaction.atomic()` + stock `select_for_update` + price snapshots |
| `UserOrderController` + `UserOrderRepository.UserOrders` | Customer history | `GET /orders`, `GET /orders/{id}`; `MyOrdersPage`, `OrderDetailPage` |
| `AdminOperationsController` + `UserOrderRepository` | Admin order list/status/payment | `GET/PATCH /admin/orders*`; `AdminOrdersPage`, `AdminOrderDetailPage` |
| `BookController` + `BookRepository` + `BookDTO` | Book CRUD + cover | `books` admin views/serializers; `BooksPage`, `BookFormPage` |
| `GenreController` + `GenreRepository` + `GenreDTO` | Genre CRUD | `genres` app; `GenresPage`, `GenreFormPage` |
| `StockController` + `StockRepository` + `StockDTO` | Stock list + absolute set | `inventory` app (`GET/PUT /admin/stock`); `StockPage`, `StockFormPage` |
| `ReportsController` + `ReportRepository` + stored procedure | Top-5 report | `reports` app aggregate query; `ReportsPage` |
| `FileService` | Cover storage/delete | `core/validators.py` + `books` serializer `ImageField`; local `MEDIA_ROOT` or object storage (D4) |
| Razor views (`Home`, `Cart`, `UserOrder`, admin pages) | UI | React pages + Tailwind components (see `PROJECT_ARCHITECTURE.md` §9.2) |
| `_Layout` (public nav, cart badge, auth links) | Shell | `StoreLayout`, `Navbar`, `CartContext` count |
| `_AdminLayout` (sidebar) | Admin shell | `AdminLayout`, `AdminSidebar` under `/admin/*`, `AdminRoute` guard |
| `_LoginPartial` | Auth-aware nav | `Navbar` with `useAuth()` |
| `_Notifications` | TempData alerts | `ToastContext` → toast component |
| `CheckoutModel` | Checkout form | `CheckoutPage` + `POST /orders` serializer |
| `BookDisplayModel` | Home view model | API list response + client state |
| `StockDisplayModel` / `StockDTO` | Stock read/write | Stock serializers |
| `UpdateOrderStatusModel` | Status form | `PATCH /admin/orders/{id}/status` body `{status}` |
| `OrderDetailModalDTO` | Modal lines | `AdminOrderDetailPage` / modal component |
| `TopNSoldBooksVm` | Report envelope | `GET /admin/reports/top-selling` response |
| `appsettings*.json` | Config | `.env` + `django-environ` (D2, D4) |
| Deployment files (original repo) | Deployment | Not carried over (owner decision 2026-11-26). Deployment target is local Windows development: `python manage.py runserver` + `npm run dev`, MySQL 8 installed locally, secrets in `.env` |

---

## 3. Business-rule parity matrix

### 3.1 Rules preserved exactly (where possible)

| # | Rule | Where |
|---|---|---|
| BR1 | One cart per user; created on first add | `cart.Cart` OneToOne |
| BR2 | Adding an existing line increments quantity; first add captures the book price | `cart.services.add_item` + unique `(cart, book)` |
| BR3 | Decrement removes the line at 1 | `PATCH`/`DELETE` cart item |
| BR4 | Checkout creates Pending/unpaid order, copies lines, decrements stock, clears cart, atomically | checkout service |
| BR5 | Checkout fails when cart is empty or stock is insufficient | typed 400/409 |
| BR6 | Admin sets any order status; payment flag is independent | admin endpoints |
| BR7 | Stock is set to an absolute value, row created if absent | `PUT /admin/stock/{book_id}` |
| BR8 | Top-selling = paid orders within date range, grouped by book, top N (default 5), default last 7 days | reports query |
| BR9 | Catalog is public; cart/orders require login; admin area is admin-only (except the original report bug) | DRF permissions |
| BR10 | Search is title-based; genre filter is exact | `GET /books` params |
| BR11 | Book cover max 1 MB, jpg/jpeg/png (extend to webp per D4) | image validator |
| BR12 | Missing cover falls back to a placeholder image | `BookCover` component + `NoImage` asset |
| BR13 | Seeded catalog/statuses reproduce (without credentials) | seed command/data migration |

### 3.2 Deliberate improvements (require approval — see §8)

| # | Improvement | Decision |
|---|---|---|
| IM1 | Enforce stock on add-to-cart and quantity update, not just at checkout | D12 |
| IM2 | DECIMAL money, use stored `UnitPrice` for all totals | D1, D15 |
| IM3 | `PROTECT`/soft-delete for catalog entities; snapshots on order items | D5 |
| IM4 | Real FKs for cart/order users | DATABASE_DESIGN DEL-2 |
| IM5 | Restore stock when an order becomes Cancelled/Returned/Refund | D11 |
| IM6 | Status transition rules | D13 |
| IM7 | Remove the report authorization bug (admin-only) | S1 |
| IM8 | Pagination/search/sorting on catalog and admin lists | D14 |
| IM9 | Unique genre name, unique cart line | DEL-6 |
| IM10 | Stock row auto-created (quantity 0) when a book is created | DEL-10 |
| IM11 | First admin provisioned securely; no seeded password | D2 |
| IM12 | Immutable order totals + `paid_at` + optional `order_number` | DEL-7 |
| IM13 | Sales summary endpoint/dashboard | **Out of MVP (D10)** |

### 3.3 Known original defects this plan must not reproduce

- Hardcoded admin credentials and DB SA password.
- Mutating GET endpoints.
- Silently swallowed cart/checkout exceptions.
- Publicly accessible report.
- Deleting catalog data cascading into orders.
- Float money; live-price totals; missing stock-row crashes (`NullReferenceException` in cart when a book has no stock row).
- Connection-string name mismatch (`DefaultConnection` vs `conn`) breaking non-Development startup.
- Email confirmation required with no email provider.

---

## 4. Security implementation plan

### 4.1 JWT authentication

- **Library:** `djangorestframework-simplejwt`.
- **Tokens:** short-lived access (10–15 min), refresh (1–7 days), `ROTATE_REFRESH_TOKENS=True`, `BLACKLIST_AFTER_ROTATION=True`; blacklist app installed.
- **Algorithm:** HS256 with a high-entropy `SECRET_KEY` from env (single service). Switch to RS256 only if a separate auth service appears.
- **Claim checks:** user `is_active`; role read from DB on each request path that needs it (DRF permission reads `request.user`, which is loaded from the token's user id — no role claim trusted).
- **Client storage (D6, approved):** access token in memory; refresh token in an `HttpOnly; Secure; SameSite=Lax` cookie; `/auth/refresh` and `/auth/logout` require a CSRF token. No tokens in `localStorage`.
- **Revocation:** logout blacklists refresh; password change blacklists all refresh tokens for that user (maintain `outstanding_token` per user); token reuse detection via blacklist.
- **Transport:** HTTPS only in production (HSTS), never tokens in URLs or logs.
- **Tests:** expired access → 401; refresh rotation; reuse of revoked refresh → 401; customer on admin route → 403.

### 4.2 Password hashing

- Argon2id via `argon2-cffi` (`PASSWORD_HASHERS` with Argon2 first, PBKDF2 fallback); Django-managed parameters, rehash on login when settings change.
- Password policy (D16): minimum 10–12 chars, block common/breached passwords (optional `django-zxcvbn-password`), no composition rules that encourage weak patterns. Never email or log passwords.
- Login throttling and generic error messages; optional lockout after N failures.

### 4.3 Roles & permissions

- Single `role` field; `IsAdminRole` permission class; every admin URL under `/admin/*` uses it plus `IsAuthenticated`.
- `IsOwnerOrAdmin` for `/orders/{id}`; non-owners get 404, not 403, to avoid existence leaks.
- Customers can never change order status/payment/stock, even via direct IDs.
- Django admin exposed only to `is_staff`/`is_superuser`, ideally behind an IP allow-list or disabled in production if not needed.
- Permission test matrix: anonymous / customer / admin × every endpoint.

### 4.4 API hardening

- DRF defaults: `IsAuthenticated`; catalog/auth endpoints opt in to `AllowAny` explicitly (grep-able allow-list).
- Serializers validate all input: required fields, max lengths, decimal bounds, email format, enum choices, allow-list `ordering`, pagination caps, integer ranges.
- No raw SQL except vetted aggregates; no `eval`, no dynamic filter strings.
- Consistent error handler; generic 500 messages; debug off in prod.
- Throttling per §1.4 of `API_PLAN.md`; separate scopes for login/register/reset.
- CORS allow-list from env; credentials only if cookie refresh is chosen.
- Security headers: HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, optional CSP for API; React static host sets CSP for the SPA.
- CSRF: session/Django admin protected by Django; JWT header endpoints are not CSRF-prone; the refresh-cookie flow must include CSRF protection.
- IDOR tests for cart/order/covers.

### 4.5 Image upload validation

1. Admin-only endpoint; authenticated + role check before parsing the file.
2. Size cap (1 MB default, env-configurable) enforced before full read.
3. Extension allow-list **and** Pillow `Image.open().verify()` + format allow-list (`JPEG`, `PNG`, `WEBP` per D4).
4. Reject images with unreasonable dimensions (e.g. > 6000 px) and decompression bombs (`Image.MAX_IMAGE_PIXELS`).
5. Server-generated filename (UUID + canonical extension); never trust `Content-Disposition`/original name; store outside the code tree.
6. Optional re-encode to strip EXIF and normalize pixels.
7. Delete replaced files only after DB success; clean orphans on failure.
8. Serve via the media host with `nosniff`; no SVG; no executable directory.
9. Frontend validates type/size for UX only; server remains authoritative.

### 4.6 Secrets & environment

| Variable (example) | Purpose |
|---|---|
| `DJANGO_SECRET_KEY` | Core secret (JWT signing) — generated per environment |
| `DJANGO_DEBUG` | `false` in prod |
| `DJANGO_ALLOWED_HOSTS` | Host allow-list |
| `DATABASE_URL` | `mysql://user:pass@host:3306/db` |
| `CORS_ALLOWED_ORIGINS` | SPA origin(s) |
| `JWT_ACCESS_MINUTES`, `JWT_REFRESH_DAYS` | Token lifetimes |
| `MEDIA_ROOT`, `MEDIA_URL` (or storage creds) | Uploads |
| `EMAIL_*` | Reserved — not used in MVP (D3) |
| `ADMIN_BOOTSTRAP_EMAIL` | Optional; password is never stored in env in plaintext — use a management command prompt or one-time token |
| `THROTTLE_*` | Rate limits |

- `.env` git-ignored; `.env.example` contains placeholders only; production secrets come from the platform secret store.
- Separate settings modules; production fails fast if required env vars are missing.
- Rotate any credential that ever existed in the original repository (admin account, SA password) when the old system is decommissioned.
- No default admin account, no emailed password, no seed password.

### 4.7 Logging & audit

- Structured logs for auth failures, checkout conflicts, admin status/payment edits (actor, order, from/to, timestamp), and upload rejections.
- Never log tokens, passwords, full addresses, or hashes.
- Optional `AdminActionLog` model for auditability (recommended).

---

## 5. Phased roadmap

> Each phase ends with tests + a manual walkthrough. Status is tracked in `DEVELOPMENT_PROGRESS.md`.

### Phase 0 — Decisions & prerequisites — **Complete (2026-11-26)**
- All decisions D1–D16 finalized: D1–D8 and D10–D16 approved; D9 not applicable (§8, §8.1).
- Data policy confirmed: fresh MySQL; idempotent seed; no user, password, cart, or order migration (D8).
- Seed contract recorded in `DEVELOPMENT_PROGRESS.md` §6; placeholder cover asset confirmed.
- **Exit met.** No implementation has started; Phase 1 awaits the owner's instruction.

### Phase 1 — Repository scaffold — **Complete (2026-11-26)**
- `backend/`: Django project, placeholder apps, base/dev/prod settings split, env loading, ruff, pytest.
- `frontend/`: Vite + React + Tailwind, router/layout shell, axios client, Vitest, ESLint.
- `.env.example` and README Windows local instructions (venv + `manage.py runserver`; `npm install` + `npm run dev`) against a locally installed MySQL 8.
- **Exit met:** `manage.py check`, API health endpoint (MySQL-backed), frontend dev server, tests, and production build verified. Details in `DEVELOPMENT_PROGRESS.md` §4 and §7.

### Phase 2 — Data layer — **Complete (2026-11-30)**
- Implement `accounts.User`, `genres.Genre`, `books.Book`, `inventory.Stock`, `cart.Cart/CartItem`, `orders.OrderStatus/Order/OrderItem`.
- Constraints, indexes, on-delete policies; initial migrations; status data migration; idempotent catalog seed command; `create_admin`.
- **Exit met:** migrations apply cleanly on empty MySQL; constraint/PROTECT tests pass; seed produces 6 genres/30 books/10 stock/6 statuses and is idempotent without overwriting admin edits. 51 backend tests pass; details in `DEVELOPMENT_PROGRESS.md` §4.2.

### Phase 3 — Authentication & accounts
- SimpleJWT setup (rotation/blacklist), register/login/refresh/logout/me/change-password endpoints, throttling, role permission, admin provisioning. **No SMTP, email verification, password reset, 2FA, external login, or data export (D3, D7).**
- React auth context, login/register/profile pages, route guards, axios refresh interceptor using the refresh cookie (D6).
- **Exit:** role matrix tests pass; token rotation/reuse tests pass; SPA login/logout/change-password works.

### Phase 4 — Catalog (public + admin)
- Public book list/detail with search/genre/sort/pagination; genre list.
- Admin genre CRUD; admin book CRUD with validated image upload; placeholder handling; archive/delete rules.
- React home, book grid, filters, admin book/genre pages.
- **Exit:** search/filter parity checks; upload accepts valid and rejects invalid/oversized; deleting a referenced entity returns 409 (or archives).

### Phase 5 — Cart
- Cart endpoints with stock-aware add/update; lazy cart creation; count/subtotal; concurrency lock.
- React cart page with quantity stepper, stock guards, badge in navbar.
- **Exit:** add/increment/decrement/remove; cannot exceed stock; anonymous gets 401; two simultaneous increments do not lose updates.

### Phase 6 — Checkout & orders
- Checkout service (atomic, locked stock, snapshots), customer orders list/detail, success/failure UX.
- **Exit:** happy path reduces stock and clears cart; insufficient stock rolls back fully; totals correct after admin price changes; double-submit guarded.

### Phase 7 — Admin order operations
- Admin order list (filters/search/pagination), detail, status update, payment update, status catalog; audit logging.
- React admin orders table + detail + dialogs; status badges.
- **Exit:** customer forbidden; status/payment changes reflect for customer; transitions governed per D13; stock restore per D11.

### Phase 8 — Inventory
- Admin stock list/detail/set; virtual zero for missing rows; auto-create row on book creation.
- React stock page/search/edit.
- **Exit:** setting stock to 0 makes book unpurchasable; negative rejected; new book purchasable after stock set.

### Phase 9 — Reports
- Top-5-selling-books query replacing the stored procedure (date range, limit, paid-only, excluding Cancelled/Returned/Refund per D10). **No sales-summary/dashboard KPIs (D10).**
- React reports page with date filter and empty state; the admin dashboard stays a static landing page.
- **Exit:** numbers match hand-computed SQL for a known dataset; admin-only (customer 403); invalid ranges 400.

### Phase 10 — Security & quality pass
- Full permission matrix tests, IDOR, CSRF/cookie flow, upload abuse tests, throttle tests, dependency audit, headers/CORS, error-shape consistency.
- Frontend accessibility/responsive pass; console/network cleanliness; no token leakage.
- **Exit:** checklist in §7 complete; no high/critical findings.

### Phase 11 — Data migration — **Not applicable**
- Closed by D8 (2026-11-26): no live data exists; users, passwords, carts, and orders are not migrated.
- No ETL, old-user-ID mapping, or password-hash work will be performed.

### Phase 12 — Cutover / launch
- No legacy write-freeze, export, or import is required (D8).
- Smoke tests; DNS/HTTPS; backups; monitoring; runbook.
- **Exit:** production smoke test of every feature; rollback plan ready.

---

## 6. Risks & mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Business decisions left ambiguous | Rework | Resolved 2026-11-26 — D1–D16 finalized; one source of truth in §8 |
| Secret/credential leakage in repo or config | Critical | No credential reuse; scan repo; rotate old credentials; `.env` ignored |
| Overselling under concurrency | High | `transaction.atomic` + `select_for_update` on stock, deterministic lock order, integration test with threads |
| Order history corruption by catalog deletes | High | `PROTECT` + snapshots + archive UX |
| Idempotent seed drift (duplicates or overwritten admin edits) | Medium | Stable seed keys/IDs; `get_or_create` (never overwrite existing rows); run-twice test; seed is setup-only, not boot-time |
| Image upload abuse | High | Server-side type/size/dimension validation, random names, non-executable storage |
| Behaviour drift vs original | Medium | Parity matrix + side-by-side walkthrough with both apps running |
| MySQL collation differences | Low | utf8mb4 CI collation; explicit `iexact/icontains` tests |
| Timezone/price rounding bugs | Medium | Store UTC, decimal everywhere, golden-value tests |
| Report numbers differ from the original due to the approved status exclusion (D10) | Low | Golden-value tests; document the approved difference |
| CORS/JWT misconfiguration in production | Medium | Env-driven allow-lists; staging smoke tests |
| Scope creep from optional extras (2FA, sales dashboard, payments) | Medium | Extras gated behind decisions; MVP parity first |

---

## 7. Definition of done / parity checklist

- [ ] Anonymous: browse, search, filter, paginate; cannot access cart/orders/admin.
- [ ] Register/login/logout/refresh; password change. (No email verification or password reset in MVP — D3.)
- [ ] Customer: add/update/remove cart lines; stock limits enforced; badge correct.
- [ ] Checkout: order created, stock decremented, cart cleared, totals from snapshots.
- [ ] Customer sees own orders only; admin sees all; ownership tested (404 for others).
- [ ] Admin: book/genre CRUD with upload validation; stock set; order status/payment; reports.
- [ ] Report admin-only and numerically verified.
- [ ] Deletes/archives never destroy order history.
- [ ] All admin mutations logged; no silent failures; consistent error format.
- [ ] No hardcoded credentials anywhere; `.env.example` only; secrets from env.
- [ ] Migrations reproducible; seed idempotent; `create_admin` works without a default password.
- [ ] Tests: unit (rules), API (permissions/validation/checkout), frontend component tests, manual E2E walkthrough.
- [ ] Docs updated: API (OpenAPI if adopted), README runbook, `DEVELOPMENT_PROGRESS.md`.

---

## 8. Decision record — finalized 2026-11-26

**Status key:** **Confirmed** = approved by the project owner; **N/A** = closed as not applicable. All 16 decisions are final.

> Owner approval (2026-11-26): **D1–D8 and D10–D16 approved as recorded; D9 closed as not applicable.** These values are the implementation baseline.

| ID | Decision | Recorded value | Status |
|---|---|---|---|
| D1 | Currency & money precision | **INR (₹)**; the original seeded numeric prices are kept unchanged and interpreted as INR; all money `DECIMAL(10,2)`; no tax or shipping | **Confirmed** |
| D2 | First admin provisioning | `create_admin` management command (email argument, password prompted or supplied via a one-time secret); no seeded admin, no default password | **Confirmed** |
| D3 | Email verification & SMTP | SMTP, email verification, and password reset are **outside the MVP**; registration signs the user in immediately | **Confirmed** |
| D4 | Cover image storage | Local `MEDIA_ROOT` in development; pluggable S3-compatible storage in production; max **1 MB**; formats **JPG, JPEG, PNG, WEBP**; server-validated via Pillow; EXIF stripped | **Confirmed** |
| D5 | Catalog delete strategy | **Archive books** (`is_active=False`); **genres** may be deleted only when no books reference them (otherwise `409`); FKs use `PROTECT`; never cascade into order history | **Confirmed** |
| D6 | JWT client storage | Access token (15 min) kept **in memory**; refresh token (7 days) in an **HttpOnly, Secure, SameSite=Lax** cookie with CSRF protection; rotation + blacklist; reuse detection | **Confirmed** |
| D7 | Identity extras scope | MVP: email/password login, refresh, logout, profile, change password. **No** 2FA, external logins, claims, or personal-data export/delete | **Confirmed** |
| D8 | Live data migration | **No live data.** Fresh MySQL database; recreate genres, catalog, stock, and order statuses via an idempotent seed. Do **not** migrate users, passwords, carts, or orders | **Confirmed 2026-11-26** |
| D9 | Migrated user passwords | No users are migrated, so no password hash migration or forced reset is required | **N/A** |
| D10 | Report definition | Only the top-five-selling-books report: `is_paid = true`, **exclude** Cancelled/Returned/Refund; default last 7 days; default limit 5 (1–50). **No sales-summary/dashboard (R2)** | **Confirmed** |
| D11 | Restock on cancel/return/refund | Restore stock **exactly once** when an order transitions to Cancelled, Returned, or Refund | **Confirmed** |
| D12 | Stock enforcement on cart | Server-side validation on add and quantity update; max 99 per line; revalidated with row locks at checkout | **Confirmed** |
| D13 | Order status transitions | Allowed: Pending → Shipped \| Cancelled; Shipped → Delivered \| Returned; Delivered → Returned; Returned → Refund; Cancelled and Refund terminal | **Confirmed** |
| D14 | Search & pagination | Title **and** author `icontains` search; exact genre filter; ordering allow-list (`title`, `price`, `created_at`, with `-` prefix); default sort by title; page size 12, max 50 | **Confirmed** |
| D15 | Cart/order price policy | Snapshot the book price when a cart line is created; every cart/order total uses `unit_price`; price edits never rewrite history | **Confirmed** |
| D16 | Password policy | Argon2id hashing; minimum 12 characters, maximum 128; block common/breached passwords; no forced character-class composition | **Confirmed** |

### 8.1 Resolution record

| ID | Question | Resolution |
|---|---|---|
| Q1 | Currency | **INR (₹)**; the original seeded numeric prices stay unchanged and are read as INR; all money uses `DECIMAL(10,2)` |
| Q2 | Sign-off | **D2–D7 and D10–D16 approved exactly as recorded** |
| Q3 | Email/SMTP | **SMTP, email verification, and password reset deferred**; outside the MVP |
| Q4 | Sales summary | **Deferred**; implement only the original top-five-selling-books report |
| Q5 | Cover formats | **JPG, JPEG, PNG, WEBP**; retain the 1 MB limit |

**Consistency notes (2026-11-26):** D5 is applied as books-only archiving — genres have no `is_active` column and instead return `409 genre_in_use` (API G4). D11 uses an `orders_order.restocked_at` guard. API auth responses return the access token in the body and the refresh token only as an HttpOnly cookie (D6).

All Phase 0 decisions are closed. Implementation starts only on the owner's explicit instruction.

---

## 9. What is explicitly **not** planned

- No modifications to the original repository, its config, or its database.
- **No legacy data, user, password, cart, or order migration** (D8 confirmed: fresh database and seed only).
- **No SMTP/email verification/password reset, 2FA/external logins/data export (D3, D7), or sales-summary dashboard (D10)** in the MVP.
- No payment gateway integration (the original has none; `Online` is a label only).
- No claim that any phase above is complete. See `DEVELOPMENT_PROGRESS.md`.
