# DEVELOPMENT_PROGRESS

**Project:** Online Book Store rebuild — Django + DRF + React + MySQL
**Last updated:** 2026-12-11
**Overall status:** Planning complete; all decisions D1–D16 finalized (approved 2026-11-26, D9 N/A). **Phase 1 (repository scaffold) complete 2026-11-26**; **Phase 2 (data layer) complete and verified 2026-11-30**; **Phase 3 (authentication & accounts) complete and verified 2026-12-01**; **Phase 4 (catalog APIs) complete and verified 2026-12-01**; **Phase 5 (cart APIs) complete and verified 2026-12-01**; **Phase 6 (checkout & customer orders) complete and verified 2026-12-01**; **Phase 7 (admin order operations, D11 restock, D13 transitions + R1 report backend) complete and verified 2026-12-01**; **Phase 8 (inventory S1–S3, IM10 + admin inventory page) complete and verified 2026-12-02**; **Phase 9 (React reports page for R1) complete and verified 2026-12-04**; **Phase 10 (security & quality pass) implemented and verified 2026-12-07 — awaiting owner review (not marked Complete)**. **Post-Phase-10 delivery through 2026-12-11** completed the remaining customer and admin UIs and fixed multipart cover uploads; see §10. Phase 10's recorded review status is unchanged.
**Original project:** unmodified. No C# files were created, edited, renamed, or deleted.

> This file tracks real progress only. Nothing below is marked complete unless it was verified. Phase 2 added models, migrations, seeds and admin registrations only: no authentication, cart, checkout, order or report APIs, and no SMTP or password reset.

---

## 1. Status legend

| Status | Meaning |
|---|---|
| Planned | Documented, not started |
| In progress | Actively being implemented |
| Blocked | Waiting on a decision or dependency |
| Complete | Implemented **and** verified (tests + manual check) |
| Not applicable | Excluded by decision |

---

## 2. Current phase

| Item | State |
|---|---|
| Original project analysis | Complete |
| Planning documents (this set) | Complete |
| D1–D16 — decisions | **Complete — all approved 2026-11-26** (D9 N/A) |
| Q1–Q5 — resolutions | **Complete — resolved 2026-11-26** (`MIGRATION_PLAN.md` §8.1) |
| Repository scaffold (Phase 1) | **Complete — 2026-11-26** (Windows local dev; no Docker) |
| Data layer (Phase 2) | **Complete — 2026-11-30** |
| Authentication & accounts APIs (Phase 3) | **Complete — 2026-12-01** |
| Catalog APIs — books & genres (Phase 4, backend only) | **Complete — 2026-12-01** |
| Cart APIs (Phase 5, backend only) | **Complete — 2026-12-01** |
| Checkout + customer order APIs (Phase 6, backend only) | **Complete — 2026-12-01** |
| Admin order operations + R1 report (Phase 7, backend only) | **Complete — 2026-12-01** |
| Inventory S1–S3 + IM10 + admin inventory page (Phase 8) | **Complete — 2026-12-02** |
| Reports R1 + React reports page (Phase 9) | **Complete — 2026-12-04** |
| Security & quality pass (Phase 10) | **Verification complete — 2026-12-07; awaiting owner sign-off** |

**Next action:** Phase 12 (cutover/deployment) has not started; the application is not deployed. Phase 11 is N/A (D8). Phase 10's recorded status above is unchanged in this tracker; update it only with explicit owner confirmation. The post-Phase-10 UI delivery is recorded in §10.

---

## 3. Deliverables in this planning set

| Document | Contents | Status |
|---|---|---|
| `PROJECT_ARCHITECTURE.md` | Original architecture, verified feature inventory, business rules, security observations, proposed Django/React structure | Complete (planning) |
| `DATABASE_DESIGN.md` | Original schema, entity/column mapping, constraints, indexes, deltas, seed data, ETL reference (closed by D8) | Complete (planning) |
| `API_PLAN.md` | Full REST endpoint design, permissions, payloads, errors, throttling | Complete (planning) |
| `MIGRATION_PLAN.md` | Component mapping, parity matrix, security plan, phased roadmap, risks, decision record | Complete (planning) |
| `DEVELOPMENT_PROGRESS.md` | This tracker | Complete (planning) |

---

## 4. Phase tracker

| Phase | Scope | Status | Notes |
|---|---|---|---|
| 0 | Decisions, seed contract, placeholder asset | Complete | All decisions finalized 2026-11-26; Q1–Q5 resolved; seed contract in §6 |
| 1 | Backend/frontend scaffold + Windows local dev setup (venv, Vite, local MySQL; no Docker) | **Complete** | Verified 2026-11-26; see §4.1 |
| 2 | Data layer (models, constraints, migrations, idempotent seed, create_admin) | **Complete** | Verified 2026-11-30; see §4.2 |
| 3 | Auth (SimpleJWT, roles, throttling) + auth UI | **Complete** | Verified 2026-12-01; see §4.3 |
| 4 | Catalog public + admin APIs (books, genres, images) | **Complete** | Verified 2026-12-01; backend only; see §4.4 |
| 5 | Cart API (backend) | **Complete** | Verified 2026-12-01; see §4.5 |
| 6 | Checkout + customer orders | **Complete** | Verified 2026-12-01; backend only; see §4.6 |
| 7 | Admin order operations (status/payment) | **Complete** | Verified 2026-12-01; backend only; R1 report backend pulled in per owner instruction; see §4.7 |
| 8 | Inventory | **Complete** | Verified 2026-12-02; see §4.9 |
| 9 | Reports (top-five-selling only; no sales summary — D10) | **Complete** | Verified 2026-12-04; R1 backend delivered in Phase 7 (§4.7), React page in §4.10 |
| 10 | Security/quality pass | **Verification complete — awaiting owner sign-off** | Implemented and verified 2026-12-07; see §4.11 |
| 11 | Data migration | **Not applicable** | Closed by D8 |
| 12 | Cutover/launch | Planned | Depends on Phase 10; no legacy import |

Phases 11 (N/A per D8) and 12 (not started) remain untouched. Phase 10 changed no models, migrations or approved decisions D1–D16, and did not build the deferred admin Books/Genres/Orders or customer cart/checkout/order-history UIs **at the time of that phase**. **Post-Phase-10 delivery (see §10) later built those customer and admin screens; Phase 12 (deployment/cutover) is still not started.**

### 4.1 Phase 1 record (2026-11-26)

**Scope delivered**
- `backend/`: Django 5.2 project, eight placeholder apps, base/dev/prod settings split, `.env` loading via django-environ, ruff, pytest; health endpoint at `/api/v1/health/`; OpenAPI schema/docs in debug mode.
- `frontend/`: Vite + React + Tailwind scaffold, layout/router shell, Axios client with refresh handling, Vitest, ESLint.
- `README.md`: Windows 10/11 local setup — venv, `pip install -r requirements/dev.txt`, local MySQL via `backend/.env`, `manage.py migrate`, `manage.py runserver`, `npm install`, `npm run dev`, Postman check.
- `.env.example` templates at the backend and frontend level; real values only in git-ignored `.env`.
- No Docker, Podman, WSL, or other container tooling is installed or required.

**Exit criteria verification**

| Check | Result |
|---|---|
| `ruff check .` | Pass |
| `python manage.py check` | No issues |
| `python manage.py migrate --check` | Clean (no pending migrations) |
| Health endpoint against local MySQL | `200 {"status":"ok","db":"ok"}` |
| API schema / docs (debug) | `/api/schema` 200; `/api/docs` 200 |
| Backend tests (`pytest`) | 5 passed |
| Frontend tests (`npm test`) | 6 passed (2 files) |
| Frontend lint (`npm run lint`) | Pass |
| Frontend production build (`npm run build`) | Success |
| Vite dev server | 200 on `http://localhost:5173/` |
| Vite `/api` proxy | `GET /api/v1/health/` → `{"status":"ok","db":"ok"}` |
| Docker-free tree | No Docker/compose/nginx files remain |

Verification used an isolated MySQL 8.4 instance on `127.0.0.1:3307` (data in git-ignored `.mysql-dev/`, credentials only in `backend/.env`); the machine's own MySQL service on port 3306 was not touched and then the temporary instance was stopped. The original C# repository was not modified.

### 4.2 Phase 2 record (2026-11-30)

**Models delivered**
- `accounts.User` — custom `AbstractBaseUser` + `PermissionsMixin`; lower-case unique email login; `full_name`, `phone_number`; `role` (`ADMIN`/`CUSTOMER`, indexed, default `CUSTOMER`); `is_active` (default true), `is_staff`, `is_superuser`; `date_joined`, `last_login`. Custom manager normalizes email and provisions superusers as `ADMIN`.
- `genres.Genre` — unique name (≤40).
- `books.Book` — title (≤200), author (≤150), `DECIMAL(10,2)` INR price with `price >= 0` check, optional `ImageField` cover, genre FK `PROTECT`, `is_active` archive flag, timestamps, `(genre, title)` index.
- `inventory.Stock` — one-to-one with book (`PROTECT`, unique), integer quantity with `quantity >= 0` check, default 0, `updated_at`; a missing row means zero.
- `cart.Cart` — one per user (unique, `CASCADE`), timestamps; `cart.CartItem` — cart/book FKs, quantity 1–99 check (D12), `unit_price >= 0` check, unique `(cart, book)`, timestamps; book/cart deletes cascade.
- `orders.OrderStatus` — unique name and stable `code`, `sort_order`; seeded rows with explicit IDs 1–6 (Pending, Shipped, Delivered, Cancelled, Returned, Refund).
- `orders.Order` — unique `order_number`, user `PROTECT`, status `PROTECT`, `created_at`, customer name/email/phone/address, `payment_method` (`COD`/`ONLINE`), `is_paid`, `paid_at`, `restocked_at` (D11 guard); indexes `(user, created_at)`, `(is_paid, created_at)`, `created_at`, status.
- `orders.OrderItem` — order `CASCADE`, book `PROTECT`, title/author/price snapshots (D15), quantity `>= 1`, `unit_price >= 0`, unique `(order, book)`.
- Admin registrations for all models (custom email-based user forms).
- Migrations: initial per app, `orders.0002_seed_order_statuses`, `cart.0002_cartitem_unitprice_constraint`.
- Commands: idempotent `seed_catalog` (6 genres, 30 books, 30 stock rows of 10, `--dry-run`, never touches users/carts/orders, never overwrites admin edits) and `create_admin` (prompted password, policy-validated, no defaults).

**Exit criteria verification**

| Check | Result |
|---|---|
| Migrations on a fresh isolated MySQL database | Applied cleanly |
| `python manage.py check` | No issues |
| `makemigrations --check --dry-run` | No changes detected |
| `ruff check .` | Pass |
| `pytest` (whole backend) | **51 passed** (5 pre-existing + 46 new) |
| Order status data migration | 6 rows, IDs 1–6, codes `PENDING`…`REFUND` |
| `seed_catalog` first run | 6 genres, 30 books, 30 stock rows created |
| `seed_catalog` second run | 0/0/0 created; row counts and IDs unchanged |
| Administrator edit preservation | Renamed genre, renamed/re-priced book, stock 3 all intact after re-run |
| Constraint tests | unique email, unique genre/cart line/order line/stock book, quantity bounds, non-negative money, `PROTECT`/`CASCADE` all pass |
| Seed scope | No users, carts, orders or passwords seeded; not run at startup |

The same isolated MySQL instance on port 3307 was recreated for the new `AUTH_USER_MODEL`; the 3306 service was untouched. No frontend files changed and no frontend tests were required this phase. `create_admin` was verified by automated tests with mocked prompts (no interactive terminal during verification).

### 4.3 Phase 3 record (2026-12-01)

**Scope delivered**
- Backend endpoints (all under `/api/v1/auth/`): `register/`, `login/`, `refresh/`, `logout/`, `me/` (GET), `profile/` (PATCH), `change-password/`. Serializers, views and URL wiring in `apps/accounts/`; reusable `IsAdminRole` / `IsCustomer` permissions in `apps/core/permissions.py`; cookie-based CSRF enforcement mixin in `apps/core/csrf.py`; refresh-cookie helpers and token-family revocation in `apps/accounts/tokens.py`.
- Security per D6/D16: Argon2id hashing; lower-case unique email; password 12–128 with common-password and similarity validators; access JWT 15 min held **in memory only**; refresh JWT 7 days in an HttpOnly, SameSite=Lax cookie scoped to `/api/v1/auth/` (Secure in prod, plain-HTTP dev override); readable `csrftoken` cookie + mandatory `X-CSRFToken` header on refresh/logout; rotation with blacklisting; reuse of a rotated refresh revokes the whole token family; change-password and logout blacklist tokens; inactive users cannot authenticate; generic login failure message; `email`/`role`/permission fields rejected on profile PATCH; auth endpoints throttled at 10/min (scope `auth`).
- Frontend: real `AuthContext` (silent-refresh bootstrap, login/register/logout/updateProfile/changePassword), `authService`, working login/register/profile/change-password pages with validation and error states, auth-aware store navigation (Admin link only for `ADMIN`, Sign out), single-flight refresh shared by the 401 interceptor and bootstrap (no refresh loops, StrictMode-safe).
- No SMTP, email verification or password reset (D3). No default users or hardcoded passwords. No catalog/cart/order endpoints.

**Exit criteria verification**

| Check | Result |
|---|---|
| `pytest` (whole backend) | **92 passed** (51 pre-existing + 41 new auth tests) |
| `ruff check .` | Pass |
| `python manage.py check` / `makemigrations --check` | No issues / no changes |
| `npm test` (whole frontend) | **40 passed** (9 files; 6 pre-existing + 34 new) |
| `npm run lint` / `npm run build` | Pass / success |
| Live curl smoke (14 steps) | register 201 + cookies; me 200/401; refresh 200 rotation; reuse 401 + family revoked; rotated token 401; role PATCH 400; profile PATCH 200; wrong password 401 generic; logout 204; refresh after logout 401; refresh without CSRF 403; change-password 200 + sessions revoked + new-password login 200 |
| Browser walkthrough (Vite + Django) | register → signed-in nav; login → return-to-page; profile update + toast; customer `/admin` → redirected `/`; sign out → anonymous nav; `/account` after sign-out → `/login`; full reload keeps session via silent refresh; `localStorage`/`sessionStorage` empty; refresh cookie HttpOnly |
| Concurrency | Exactly one refresh POST per bootstrap under React StrictMode (single-flight) |

Verification ran against the isolated MySQL on port 3307 (3306 untouched); scratch users created by the smoke/browser checks were deleted afterwards, leaving the seeded 6/30/30/6 state with 0 users; the temporary instance was stopped. The original C# repository was not modified.

**Deviations / notes**
- `PATCH /auth/me` in the original API_PLAN was implemented as `PATCH /auth/profile/` per the Phase 3 instruction; `API_PLAN.md` A6 updated to match.
- Issued refresh tokens are registered as `OutstandingToken` rows at issuance/rotation so family revocation and change-password can reach tokens that were never refreshed (SimpleJWT only tracks them on blacklist by default).
- Refresh-cookie `Secure` defaults to True (prod) with a dev override (`REFRESH_COOKIE_SECURE=False` in `config/settings/dev.py`) because local development is plain HTTP.

### 4.4 Phase 4 record (2026-12-01)

**Scope delivered (backend only — `API_PLAN.md` has no frontend requirement for this phase)**
- Public genre and book endpoints: `GET /api/v1/genres/`, `GET /api/v1/books/`, `GET /api/v1/books/{id}/` (AllowAny). Admin endpoints guarded by the existing `IsAdminRole`: `POST /api/v1/admin/genres/`, `PUT|DELETE /api/v1/admin/genres/{id}/`, `POST /api/v1/admin/books/`, `PUT|DELETE /api/v1/admin/books/{id}/` (scoped throttle `admin_write`, 120/min).
- Book list supports `search` (icontains OR over title/author), exact `genre` id (invalid/unknown → empty), `in_stock`, allow-listed `ordering` (`title`, `-title`, `price`, `-price`, `created_at`; anything else falls back to `title`), and page/page_size with defaults 1/12 and a 50 cap. Only `is_active` books appear in public list/detail; archived or unknown ids return 404.
- Read shapes match the plan: string 2-dp `price`, absolute `cover_image` URL or `null`, nested `genre {id,name}`, `stock_quantity` (0 without a stock row) and `in_stock`; detail adds `created_at`/`updated_at`. No internal fields (`is_active`, audit columns beyond the plan) are exposed publicly.
- Admin book create/update are multipart with price bounds (0–99,999,999.99, 2 dp), existing genre required, and an optional cover validated per D4: `.jpg/.jpeg/.png/.webp` extension **and** Pillow-verified JPEG/PNG/WEBP, 1 MB cap enforced before parsing, max 6000 px per side, UUID filename, EXIF stripped by re-encode. Files are stored before the row is written; failed writes delete the new file, and a replaced cover is deleted only after the update succeeds.
- Deletion rules (D5): `DELETE /admin/books/{id}` archives (`is_active=false`, `200 {"detail": "Book archived."}`, idempotent) and never hard-deletes; `DELETE /admin/genres/{id}` returns `409 {"detail": "Genre has books.", "code": "genre_in_use"}` when any book (including archived) references it, otherwise `204`. Reusable `Conflict` exception added to `apps/core/exceptions.py`.
- New/changed files: `apps/core/validators.py` (new), `apps/core/exceptions.py`, `apps/core/urls.py`, `apps/genres/{serializers,views,urls,admin_urls}.py`, `apps/books/{serializers,views,urls,admin_urls}.py`, `conftest.py` (media-root fixture), tests `apps/genres/tests/test_genre_api.py` and `apps/books/tests/test_book_api.py`. No model or migration changes; no frontend changes.

**Exit criteria verification**

| Check | Result |
|---|---|
| `pytest` (whole backend) | **140 passed** (92 pre-existing incl. Phase 3 auth + 48 new: 14 genre, 34 book) |
| `ruff check .` | Pass |
| `python manage.py check` / `makemigrations --check --dry-run` | No issues / no changes detected |
| Public smoke (`/genres/`, `/books/`) | genre list with counts; 30-book first page; author and title search; `-price` ordering; invalid genre → count 0; `page_size=999` → 50 rows |
| Admin smoke (`/admin/books/`, `/admin/genres/`) | create 201 with absolute cover URL served `200 image/png`; PUT 200 replaced cover (old URL 404, new 200); GIF → `Unsupported image type.`; >1 MB → size error; `-1.00` price → bound error; archive 200 + public detail 404 + repeat archive 200; genre create 201 / update 200 / delete 204; referenced genre delete `409 genre_in_use` |
| Permission matrix (live) | customer admin write 403; anonymous admin write 401 (also covered by tests) |
| Frontend | Unchanged; no npm run required (no frontend files touched) |

Verification ran against the isolated MySQL on port 3307 (3306 untouched). The smoke created one admin, one customer, one book and one genre and then removed them plus uploaded files, restoring 30 active books / 6 genres / 0 users and an empty media directory; both the dev server and MySQL instance were stopped afterwards. The original C# repository was not modified.

**Deviations / notes**
- Genre `book_count` counts active books only (plan did not specify; matches what the public genre filter returns).
- B5 is archive-only: there is intentionally no hard-delete code path, so the plan's `book_in_use` 409 and cart-line removal are not reachable in this phase; cart models were not touched.
- Non-allow-listed `ordering` values fall back to `title` rather than returning 400; `in_stock` accepts `true/1/false/0` and ignores other values.
- Admin create/update respond with the detail shape (timestamps included). `/admin/books/{id}/` and `/admin/genres/{id}/` deliberately do not serve GET (405); admin book detail operates on archived rows too, but there is no reactivation endpoint in this phase.
- Size-limit check runs before Pillow parsing (MIGRATION_PLAN §4.5 step 2) by overriding `to_internal_value` in `CoverImageField`; the validator repeats the size check as defence in depth.

### 4.5 Phase 5 record (2026-12-01)

**Scope delivered (backend only — `API_PLAN.md` §6 defines APIs, no React cart UI requirement)**
- Endpoints: `GET /api/v1/cart/`, `DELETE /api/v1/cart/`, `POST /api/v1/cart/items/`, `PATCH|DELETE /api/v1/cart/items/{book_id}/`. All require authentication (any role) and are throttled under scope `cart` (60/min). Every query is scoped through `request.user`, so carts are per-customer and isolated.
- Lazy carts: `GET` returns a virtual empty cart (`id: null`, zeros) without creating a row; the first add creates the `Cart`. `DELETE /cart` clears lines and returns the empty cart; `DELETE /cart/items/{book_id}` is idempotent (`200`); `PATCH` on a line not in the caller's cart is `404`.
- Add/increment semantics: `POST` accepts `book_id` and optional `quantity` (default 1); `201` for a new line, `200` for an increment, always returning the full cart body. Quantity stays 1–99; existing lines increment instead of duplicating. Stock is enforced server-side against the resulting quantity (missing stock row = 0) → `409 insufficient_stock` with the plan's detail/fields shape; increments past 99 → `400`.
- Price snapshots (D15): `unit_price` is copied from `book.price` when the line is created and is never rewritten by increments or `PATCH`; the embedded `book.price` remains the current catalog price. Archived books cannot be added (`400` `book_id` error) and unknown ids get the same error; pre-existing lines for later-archived books remain editable within stock limits.
- Totals computed with `Decimal` only: `line_total = unit_price × quantity`, `subtotal` summed, `total_quantity` and `item_count` derived; all money as 2-dp strings. `can_increment` = `quantity < min(stock_quantity, 99)`.
- Concurrency: add/update use `transaction.atomic()`, lock the cart row then the line (`select_for_update`) so concurrent increments serialize; the `(cart, book)` unique constraint backs race safety.
- New files: `apps/cart/services.py`, `apps/cart/serializers.py`, `apps/cart/views.py`, `apps/cart/urls.py`, `apps/cart/tests/test_cart_api.py`; `apps/core/urls.py` wires `/cart/`. No model, migration or frontend changes.

**Exit criteria verification**

| Check | Result |
|---|---|
| `pytest` (whole backend) | **157 passed** (140 pre-existing + 17 new cart tests) |
| `ruff check .` | Pass |
| `python manage.py check` / `makemigrations --check --dry-run` | No issues / no changes detected |
| Cart tests | empty virtual cart (no row); add 201 and duplicate add 200 with one line; PATCH keeps snapshot after price change; DELETE idempotent; clear; Decimal totals (`0.10 × 3` → `0.30`, subtotal `26.28`); bounds 0/100; stock 409 (add, increment, patch) incl. missing stock row; archived/unknown book 400; unauthenticated 401 on all five endpoints; two-customer isolation (other PATCH 404, DELETE no-op, owner unaffected); admin own cart works |
| Live curl smoke | empty cart; seeded add qty 2 (`25.98`), duplicate → qty 3 (`38.97`), PATCH → 1; scratch book snapshot (unit `10.00` after admin price → `20.00`, qty 3 line `30.00`); `409` "Only 5 item(s) available."; archived add → `400 Book is not available.`; anonymous `401`; second customer sees empty cart, PATCH `404`, DELETE `200`, owner line intact; remove/clear → `0.00` |
| Frontend | Unchanged; no npm run required |

Verification ran against the isolated MySQL on port 3307 (3306 untouched). Smoke scratch book/stock, admin and two customers, carts and items were removed afterwards, restoring 30 books / 6 genres / 30 stock rows / 0 users / 0 carts / 0 items; the dev server and MySQL instance were stopped. The original C# repository was not modified.

**Deviations / notes**
- `quantity` defaults to `1` on `POST /cart/items` when omitted (the plan's body always shows it; defaulting is additive).
- Archived-book rejection is a `400` field error (`book_id`), not a `409`; `409` is reserved for `insufficient_stock` as specified.
- No multi-threaded concurrency test was added; lost-update prevention relies on the documented row locks (`select_for_update`) and the unique `(cart, book)` constraint.

---

### 4.6 Phase 6 record (2026-12-01)

**Scope delivered (backend only — `API_PLAN.md` §7; no frontend checkout UI requirement)**
- Endpoints: `POST /api/v1/orders/` (O1 checkout), `GET /api/v1/orders/` (O2 history), `GET /api/v1/orders/{id}/` (O3 detail). All require authentication; history/detail are scoped to the caller (Admin role may view any order per the plan's "Owner/Admin"); non-owner detail → `404`. No customer write endpoints (`PATCH|PUT|DELETE` → `405`). Admin order operations (AO1–AO3), restocking (D11) and status transitions (D13) remain Phase 7.
- Checkout service (`apps/orders/services.py::checkout`), one `transaction.atomic()`: lock cart row → load lines by `book_id` → empty cart `400 cart_empty` → missing/archived book `404 book_unavailable` → lock `Stock` rows `select_for_update().order_by("book_id")` (deterministic, deadlock-free) → shortage `409 insufficient_stock` with `fields.items [{book_id, requested, available}]` (missing stock row = 0) → create Order (Pending, `is_paid=false`) → `bulk_create` OrderItem snapshots → decrement stock → hard-delete the cart row (DATABASE_DESIGN §2.6). Any failure rolls back everything; stock is deducted only on full success.
- Nothing financial or identity-related is trusted from the client: `unit_price` from `CartItem.unit_price` (D15 add-time snapshot, never rewritten), `book_title`/`book_author` from the current Book, `Decimal` totals as 2-dp strings, owner always `request.user`. Body accepts only the five customer/payment fields; `is_paid`, `paid_at`, `status` etc. are ignored. `ONLINE` orders are created unpaid (no gateway; D3-era deferral); `paid_at`/`restocked_at` stay `null` and are not serialized.
- Order numbers `ORD-{created_at:%Y%m%d}-{pk:06d}` assigned inside the transaction via a temporary unique placeholder — collision-free, matches the plan's example.
- O2 summary-only list, newest first, `StandardPagination` (12/50); `subtotal`/`item_count`/`total_quantity` via queryset annotations. O3 adds customer/shipping fields and full items.
- New files: `apps/orders/services.py`, `apps/orders/serializers.py`, `apps/orders/views.py`, `apps/orders/urls.py`, `apps/orders/tests/test_order_api.py`; `apps/core/urls.py` wires `/orders/`. No model, migration or frontend changes; `restocked_at` and the six seeded statuses untouched.

**Exit criteria verification**

| Check | Result |
|---|---|
| `pytest` (whole backend) | **183 passed** (157 pre-existing + 26 new order tests) |
| `ruff check .` | Pass |
| `python manage.py check` / `makemigrations --check --dry-run` | No issues / no changes detected |
| Order tests | COD success (number format, Pending, unpaid, subtotal `25.98`, snapshots, stock 10→8, cart row deleted); empty cart 400; insufficient stock 409 + full rollback (order/items/stock/cart unchanged); missing stock row = 0; archived book 404; multi-item Decimal totals (`26.28`); price snapshot preserved after admin price edit; forced mid-transaction failure rolls back; second submit 400; **threaded two-buyer concurrency test** (stock 1 → exactly one success, one 409, stock 0, one order); COD/ONLINE both unpaid; `is_paid`/`paid_at`/`status` in body ignored; PATCH/PUT/DELETE 405; field validation; history newest-first + pagination; detail; isolation (other user's list empty, detail 404); admin sees any order; anonymous 401 on all three |
| Live smoke (30/30 checks) | register → empty-cart 400; seeded COD checkout 201 (`ORD-20261201-000003`, subtotal `21.98`, stock 10→8, cart cleared); ONLINE 201 unpaid; PATCH 405; `is_paid:true` ignored; stock shrunk after add → 409 with per-book availability, cart/stock intact; archived book → 404 `book_unavailable`; clear cart; history count 3 newest-first; detail customer fields; second customer empty list + 404; admin detail 200; anonymous 401 |
| Frontend | Unchanged; no npm run required |

Verification ran against the isolated MySQL on port 3307 (3306 untouched). Smoke orders/items were deleted before users (PROTECT FKs), scratch book/stock removed, seeded stock restored — 30 books / 6 genres / 30 stock rows / 0 users / 0 orders / 0 carts; dev server and MySQL instance stopped. The original C# repository was not modified.

**Deviations / notes**
- `Idempotency-Key` (plan: "recommended") **not implemented** — no approved storage/design for it. Double-submit is instead guarded by the cart row lock + atomic cart deletion (second submit → `400 cart_empty`), covered by the concurrency test. Flagged for a future decision.
- The 409 `insufficient_stock` body shape (`fields.items` list) was chosen to satisfy "including per-book availability"; the plan does not fix an exact shape.
- The cart row is hard-deleted on successful checkout per DATABASE_DESIGN §2.6 (not just its lines).
- Order-number padding is 6 digits; ids beyond 999999 would widen the suffix (uniqueness unaffected).

---

### 4.7 Phase 7 record (2026-12-01)

**Scope delivered (backend only; R1 report backend included per owner instruction, ahead of roadmap Phase 9)**
- Endpoints: `GET /api/v1/admin/orders/` (AO1: status code/id, `is_paid`, search over order number/customer name/email/phone, inclusive UTC `date_from`/`date_to`, `expand=items`, 12/50 pagination, newest first), `GET /api/v1/admin/orders/{id}/` (AO2: O3 detail + `paid_at`/`restocked_at`), `PATCH /api/v1/admin/orders/{id}/status/` (AO3), `PATCH /api/v1/admin/orders/{id}/payment/` (AO4), `GET /api/v1/admin/order-statuses/` (AO5), `GET /api/v1/admin/reports/top-selling/` (R1). All `IsAdminRole`; customer → 403, anonymous → 401; PATCH endpoints throttle `admin_write`.
- D13 (`services.update_status`): order row locked in `transaction.atomic()`; map Pending→Shipped|Cancelled, Shipped→Delivered|Returned, Delivered→Returned, Returned→Refund; Cancelled/Refund terminal. Invalid → `409 invalid_status_transition` with `fields.allowed` (sorted; `[]` terminal). Same-status repeat → 409 (no self-moves), so **no new idempotency mechanism was introduced** (Phase 6 note stands; `Idempotency-Key` still unimplemented and undecided).
- D11 (`services.restock_order`, reusable): order row lock + `restocked_at` exactly-once guard; Stock rows locked by `book_id`; purchased quantities added back; `restocked_at` stamped in the same transaction as the status change (full rollback on failure). Returned→Refund never double-restocks. Missing stock rows are recreated inside the transaction and the purchased quantity restored (follow-up fix, see §4.8). Threaded tests: concurrent cancels → one 200/one 409, stock restored once; concurrent `restock_order` calls → one True/one False.
- AO4: explicit boolean; false→true stamps `paid_at`, true→false clears it, repeats are no-op 200; order row locked. Approved manual payment marking (original parity); still no gateway.
- Audit: structured `logger.info` (`order_status_changed`, `order_payment_changed` with order/admin ids, from/to, timestamp). DATABASE_DESIGN defines no audit table, so logging avoids a new model/migration.
- R1 (`apps/reports`): one grouped `OrderItem` query — `is_paid=True`, `created_at` in `[start, end+1d)` UTC, exclude Cancelled/Returned/Refund, `Sum(quantity)` per book, top `limit` (default 5, 1–50), ties by `book_id`; defaults today−7…today; range ≤ 366 days; invalid → 400; plan's exact response shape; archived books still reported. R2 stays out (D10).
- New files: `apps/orders/admin_urls.py`, `apps/orders/tests/test_admin_order_api.py`, `apps/reports/{services,serializers,views,urls}.py`, `apps/reports/tests/{__init__,test_report_api}.py`. Modified: `apps/orders/{services,serializers,views}.py`, `apps/core/urls.py`, `conftest.py` (status-seed fixture for transactional tests, which truncate migration data). No model/migration/frontend changes.

**Exit criteria verification**

| Check | Result |
|---|---|
| `pytest` (whole backend) | **282 passed** (183 pre-existing + 99 new: 82 admin-order + 17 report) |
| `ruff check .` | Pass |
| `python manage.py check` / `makemigrations --check --dry-run` | No issues / no changes detected |
| Transition tests | all 6 valid moves; all 30 invalid pairs (incl. self-moves and terminal sources) → 409 with correct `allowed`; numeric id + lowercase codes accepted; bad/missing status 400; audit log asserted |
| Restock tests | cancel/return restore; refund-after-return does not; shipped/delivered do not; multi-book; missing stock row skipped; service exactly-once; repeated request no double restock; forced `Stock.save` failure rolls back status + `restocked_at` + stock; two threaded concurrency tests |
| Report tests | paid-only; Cancelled/Returned/Refund excluded; Delivered counts; default 7-day window incl. boundary; explicit inclusive range; default limit 5 + explicit limit; invalid params 400; empty results; archived book reported; permissions |
| Live smoke (27/27 checks) | checkout → AO1 filters/dates/expand → AO2 audit fields → PENDING→SHIPPED→RETURNED (stock +2) → REFUND (no double restock) → terminal 409 → AO4 paid → R1 counts only the paid DELIVERED order (3 units), default dates, limit, invalid range 400; customer 403 / anon 401 on admin endpoints; customer sees updated status/payment |
| Frontend | Unchanged; no npm run required |

Verification ran against the isolated MySQL on port 3307 (3306 untouched). Smoke orders/items deleted before users (PROTECT FKs), seeded stock restored — 30 books / 30 stock rows / 6 statuses / 0 users / 0 orders; dev server and MySQL stopped. Original C# repository unchanged (`8b3c96e`, same 3 pre-existing local entries).

**Deviations / notes**
- `allowed` list is carried in `fields.allowed` to keep the established `{detail, code, fields?}` envelope (plan showed it top-level).
- Restock skips books with no stock row (plan silent; consistent with "missing row = 0" reads; S3 owns row creation). Flagged for review. **Superseded by §4.8 — missing rows are now recreated and restored.**
- "Maximum range 1 year" implemented as ≤ 366 days.
- MIGRATION_PLAN's Phase 7 lists a React admin orders UI; per the owner's restriction it was **not** built and remains deferred with Phase 9's React reports page.
- Audit is log-based (no audit table in the approved schema).

---

### 4.8 Phase 7 follow-up — D11 missing-stock-row investigation (2026-12-01)

**Issue (owner review):** `restock_order()` skipped books whose Stock row was missing, potentially losing purchased quantity permanently on cancel/return/refund.

**Findings**
- DEL-10 (DATABASE_DESIGN §8) permits missing Stock rows: "Treat absent as 0 everywhere (S1/S2/S3); no auto-create" — scoped to inventory read/set semantics, not restocking.
- The approved plan explicitly sanctions row creation elsewhere: API_PLAN S3 "creates the row if missing (parity with `ManageStock`)" and IM10 / Phase 8 "auto-create row on book creation".
- D11 (confirmed) says "Restore stock **exactly once**" with no missing-row exception.
- A purchased book always had a Stock row at checkout (missing = 0 → checkout rejected), and `OrderItem.book` PROTECT keeps the book alive; only out-of-band deletion (Django admin/shell — no API deletes stock rows) can remove the row afterwards. Skipping therefore violates D11's restore requirement in that scenario.

**Decision / change:** `restock_order()` now creates a missing Stock row (`get_or_create`, quantity 0) inside the same transaction, locks it, and adds the purchased quantity. Exactly-once (`restocked_at`), deterministic locking, and full rollback are unchanged; read paths still treat absence as 0 (DEL-10). No D11/D13 rule change, no migration.

**Verification**
- 6 new tests + 1 replaced: missing row on cancel; missing row on return; mixed missing/existing rows (12 and 4 restored); repeated restock attempts (one row, quantity once); forced `Stock.save` failure rolls back the row creation, status and `restocked_at`; threaded concurrent restock with missing row → one True/one False, exactly one row with the purchased quantity.
- Full suite **287 passed** (282 + 6 − 1 replaced); `ruff check .`, `manage.py check`, `makemigrations --check --dry-run` all clean.
- Live check on isolated MySQL 3307: checkout → delete stock row → admin cancel → row recreated with quantity 2, `restocked_at` set; repeat request 409 with no double restore; dev data restored (30/30/0/0/0); servers stopped.

---

### 4.9 Phase 8 — Inventory management (2026-12-02)

**Scope delivered (backend)**
- New `apps/inventory/serializers.py`, `views.py`, `urls.py`; `/api/v1/admin/stock/` wired in `apps/core/urls.py`.
- S1 `GET /admin/stock/`: active + archived books left-joined with stock, `search` (title `icontains`), `low_stock` (`0–1,000,000`, strict `quantity < threshold`, missing rows = 0), ordering `title, id`, standard 12/50 pagination. Rows: `{book_id, title, author, quantity, updated_at, exists}`.
- S2 `GET /admin/stock/{book_id}/`: same row shape; missing rows → virtual zero (`quantity: 0`, `updated_at: null`, `exists: false`); unknown book → 404.
- S3 `PUT /admin/stock/{book_id}/`: absolute whole number `0–1,000,000` (fractions such as 25.5 rejected rather than truncated), creates the row when absent, returns the updated row, 404 for unknown books, 405 for POST/PATCH/DELETE. One transaction with book-row then stock-row locking; concurrent sets on a missing row serialize; checkout/cart and restock lock ordering unchanged.
- IM10: `AdminBookCreateAPIView` inserts the zero-quantity Stock row inside the existing book-create transaction.
- `IsAdminRole` on all three (401 anonymous, 403 customer); S3 throttled via `admin_write`; existing error envelope used (`fields.quantity` for validation errors).
- No model, migration, checkout, cart or restock changes.

**Scope delivered (frontend)**
- `src/services/inventoryService.js` (list + absolute update through the shared axios client).
- `src/pages/admin/InventoryPage.jsx`: debounced title search (300 ms, page reset), 12-row pagination with Previous/Next, table (title, author, quantity, last updated, actions), inline row editing with client-side whole-number validation and server field errors, loading/empty/error(+Retry)/success-toast states.
- `/admin/inventory` route inside `AdminRoute`/`AdminLayout` plus an "Inventory" sidebar link.

**Verification**
- Backend: **325 passed** (287 + 38 new inventory API tests), `ruff check .` clean, `manage.py check` clean, `makemigrations --check --dry-run` → "No changes detected".
- Frontend: **51 passed** (40 + 11 new: 10 `InventoryPage`, 1 `AdminLayout`), `npm run lint` clean, `npm run build` succeeded.
- Live smoke on isolated MySQL 3307 (dev server on 8000): **31/31** checks — IM10 zero row; 401/403 permissions; zero stock rejects cart (`409 insufficient_stock`); negative/fractional/over-max rejected; unknown book 404; POST 405; set 5 → catalog in stock → cart 201 → checkout 201 → stock 4; S1 search/low_stock boundary; missing row virtual zero; archived book listed and updatable; cleanup restored 30 books / 30 stock rows / 0 users / 0 orders. Servers stopped afterwards.
- Exit criteria met: stock 0 makes a book unpurchasable, negatives rejected, a new book is purchasable once stock is set.

**Limitations / notes**
- The `low_stock` filter is API-only; the admin page does not expose it (not required by the approved frontend scope).
- IM10 applies to the admin book-create API (the only creation path); `seed_catalog` continues to seed explicit stock rows of 10.
- No increment endpoint or movement history (approved decision).

### 4.10 Phase 9 — Reports (2026-12-04)

**Scope delivered (frontend only; the Phase 7 R1 backend was kept unchanged)**
- `src/services/reportService.js`: `fetchTopSelling({startDate, endDate})` calls `GET /admin/reports/top-selling/` through the shared axios client, sending `start_date`/`end_date` only when non-empty and omitting `limit` (server default 5 — no Top N selector).
- `src/pages/admin/ReportsPage.jsx`: start/end date inputs plus Apply; initial load sends no date params and seeds the inputs and the displayed range from the response's `start_date`/`end_date` (the client never computes "last 7 days"); reversed dates blocked client-side; server field errors (e.g. 366-day cap) surfaced; table shows book title, optional cover thumbnail, author and units sold; loading, empty (`results: []`), populated and error-with-retry states.
- `/admin/reports` route inside the existing `AdminRoute`/`AdminLayout`; static "Reports (Phase 9)" sidebar placeholder replaced with a working link.
- Followed the actual R1 contract only: `{start_date, end_date, results: [{book_id, book_title, author, cover_image, units_sold}]}` — no pagination, totals or price fields.
- No backend, model, migration, decision (D1–D16) or C# changes.

**Verification**
- Frontend: **58 passed** (51 + 7 new `ReportsPage` tests; `AdminLayout` test extended for the Reports link), `npm run lint` clean, `npm run build` succeeded.
- Backend regression (unchanged code): **325 passed**; `ruff check .`, `manage.py check`, `makemigrations --check --dry-run` → "No changes detected".
- Live smoke on isolated MySQL 3307 (dev server on 8000): **16/16** checks — default response (server dates today−7..today, rows 5/4/2/1), exclusions (unpaid, Cancelled, Returned, Refund) and boundaries (T−7 00:00 included, T+1 00:00 excluded) verified, wide range (11/5/4/1), `limit=2`, T−9 window, absolute `cover_image` served as `image/png`, customer 403 / anonymous 401, and five invalid-param 400 cases.
- SQL cross-check: hand-written MySQL aggregation on the same data returned `38→5, 40→4, 39→2, 41→1` (default) and `39→11, 38→5, 40→4, 41→1` (wide), identical to the API results.
- Browser walkthrough (Vite + Django): admin login → `/admin/reports` shows the default range seeded from the server and the expected rows; empty state for a far-past range; wide custom range reorders to 11/5/4/1; backend stopped → error with Retry, restarted → Retry recovers; customer visiting `/admin/reports` is redirected to the store and sees no Admin link.
- Cleanup restored the seeded state: 30 books / 6 genres / 30 stock rows / 6 statuses / 0 users / 0 orders / 0 order items / 0 carts; the scratch cover file was deleted; dev, Vite and MySQL servers stopped. The original C# repository was not modified.

**Limitations / notes**
- The page displays the server-returned ISO dates verbatim rather than re-formatting them, avoiding the UTC-midnight day-shift that `formatDate` would introduce for date-only strings in browsers west of UTC.
- Report rows show the current catalog title/author and cover (snapshots are not used), matching the documented R1 behaviour; archived books remain reportable.
- `limit` is intentionally not exposed (D10 top-five display); the API still supports `limit` 1–50.

### 4.11 Phase 10 — Security & quality pass (2026-12-07; awaiting owner review)

**Scope and constraints**
- Test-and-fix pass over the already-built surfaces; no new product features, no model/migration changes,
  no changes to D1–D16. CSP, axe/vitest-axe, Docker and the C# repository were explicitly out of scope.
- Deferred UIs recorded as N/A at the time of Phase 10: admin Books/Genres/Orders pages and customer
  cart/checkout/order-history pages. (These were delivered after Phase 10; see §10.)

**Backend changes**
- `apps/core/exceptions.py`: unhandled exceptions now return the generic
  `500 {"detail": "An internal server error occurred.", "code": "server_error"}` envelope (exception
  logged server-side); `Http404` is normalized to `{"detail": "Not found.", "code": "not_found"}` so
  model names/queries never leak and the envelope code is stable.
- `apps/core/throttling.py`: new `OrderMutationRateThrottle` (scope `order`, non-safe methods only) and
  `LoginEmailRateThrottle` (scope `login_email`, key = SHA-256 of trimmed/lower-cased email; blank
  emails skipped). Wired into `OrderListCreateAPIView` (60/min per user for `POST /orders/`) and
  `LoginView` (existing per-IP scope retained). Rates added in `config/settings/base.py`.
- `apps/core/audit.py`: `log_admin_action()` emits one structured `apps.audit` log line
  (`actor`, `action`, `target`, `outcome`, optional details) from every admin mutation: book
  create/update/archive, genre create/update/delete (incl. blocked outcomes), stock set, and (added in
  the owner-approved follow-up, see below) order status change and payment update. No passwords,
  tokens, cookies, emails or other PII are logged; no `AdminActionLog` model/migration.
- Order audit correction (owner-approved 2026-12-07): `apps/orders/services.py::update_status()`
  replaced its ad-hoc `order_status_changed` line with `log_admin_action(admin, "order.status_change",
  "order:<pk>", from_status=…, to_status=…)` emitted via `transaction.on_commit()`; rejected
  transitions now log `outcome=rejected reason=invalid_transition requested=… from_status=…` directly
  before raising, so the attempt is recorded even though the transaction rolls back.
  `update_payment()` replaced `order_payment_changed` with
  `log_admin_action(admin, "order.payment_update", "order:<pk>", outcome=success|unchanged,
  is_paid=…)` via `transaction.on_commit()`. The operational `Order restocked …` line was kept; no
  duplicate audit events. Checkout, restock, locking and D13 behaviour unchanged.
- `apps/core/validators.py`: cover uploads reject oversized files and unsupported extensions before
  image parsing, with stable messages ("Image file is too large (maximum 1 MB).",
  "Unsupported image type.") and a generic "Upload a valid image." for corrupted content.
- Four existing rollback tests were updated to assert the new generic 500 envelope instead of a
  propagated exception; their transaction/rollback assertions are unchanged.

**New backend test modules (81 tests)**
- `apps/core/tests/test_permission_matrix.py` (36): endpoint × anonymous/customer/admin/owner matrix,
  IDOR (cart/order scoping), admin-only routes, archive/delete semantics.
- `apps/core/tests/test_security_headers_cors.py` (6): production header baseline (SSL redirect, HSTS +
  subdomains/preload, nosniff, frame DENY, referrer policy, secure cookies) and CORS allow-list,
  disallowed origin rejection and preflight.
- `apps/core/tests/test_error_envelope.py` (8): 400/401/403/404/409/429/500 envelope shape, generic
  404/500 bodies, no schema leakage.
- `apps/core/tests/test_throttling.py` (9): order POST 60/min (success then 429, GET unaffected), login
  per-IP and per-email independence, hashed cache keys, blank-email handling, throttled envelope.
- `apps/core/tests/test_admin_logging.py` (10): every admin mutation emits one structured log with
  actor/action/target/outcome and no sensitive values. Covers book/genre/stock plus order status
  success, rejected transition (`outcome=rejected`, `reason=invalid_transition`), payment success,
  payment no-op (`outcome=unchanged`), exact logger name and a no-PII assertion. The two order API
  audit tests were updated to capture `apps.audit` and assert exact messages (no substring checks).
- `apps/books/tests/test_cover_image_security.py` (12): extension/content mismatch, oversized,
  corrupted, huge-dimension, GIF/SVG rejection, no files written on rejection, replacement deletes old
  files.

**Frontend changes**
- Responsive `AdminLayout` (stacked → `md:` sidebar) and `StoreLayout` (header/nav wrap at narrow
  widths, fixing an 8 px overflow at 360 px when signed in), skip-to-content links, `main#main`
  landmark with `tabIndex={-1}`, global `:focus-visible` outline in `index.css`.
- Loading text exposed via `role="status"` (home API status, inventory, reports); existing error
  banners already used `role="alert"`.
- `api/client.js`: `refreshAccessToken()` now skips the request when no `csrftoken` cookie exists.
  Previously the anonymous bootstrap always POSTed `/auth/refresh/` and got a guaranteed 403 into the
  console/network log on every first visit. The endpoint still requires CSRF; security was not weakened.
- New/updated tests: `client.test.js` (+1), `AdminLayout.test.jsx` (skip link/nav/main), and
  `StoreLayout.test.jsx` (skip link/main).

**Dependency audits**
- `pip-audit` 2.10.1 (added to `requirements/dev.txt`): no known vulnerabilities in `base.txt` or
  `dev.txt`.
- `npm audit` initially reported 2 issues in transitive dev dependencies of ESLint: `cross-spawn`
  critical and `minimatch` low. `npm audit fix` resolved both to `cross-spawn 7.1.2` and
  `minimatch 11.0.10`; `npm audit` now reports 0 vulnerabilities. No major dependency was upgraded;
  tests/lint/build were re-run afterwards.

**Verification (all executed)**
- Backend: **406 passed** (325 before Phase 10 + 81 new; 401 before the order audit correction +
  5 cases), `ruff check .` clean, `manage.py check` clean,
  `makemigrations --check --dry-run` → "No changes detected".
- `manage.py check --deploy` with throwaway production env (`config.settings.prod`, disposable key):
  **no security warnings** (SSL redirect, HSTS + subdomains + preload, secure cookies, nosniff, frame
  DENY, referrer policy all accepted); the only output is 19 pre-existing `drf_spectacular` schema
  warnings (documentation-only).
- Frontend: **61 passed** (58 before + 3), `npm run lint` clean, `npm run build` succeeded, `npm audit`
  0 vulnerabilities.
- Live API verification (isolated MySQL 3307, Django 8000, Vite 5173): functional segment **31/31** —
  refresh cookie HttpOnly/SameSite/Path, CSRF 403/200, refresh rotation + replay 401, permission and
  IDOR checks, upload rejection, CORS allowed/disallowed + preflight, dev header baseline. Throttles
  each verified live after a server restart: order creation #61 → 429, login #11 → 429, admin write
  #121 → 429, each with `code: "throttled"`. Generic 500 verified live by stopping MySQL:
  `GET /api/v1/books/` returned the generic JSON envelope with no exception/SQL/credential detail;
  API recovered on MySQL restart.
- Browser audit (headless Chrome via CDP, fresh profile): final run **66/66** checks at 360/768/1280 px
  plus admin at 360/1280 — no horizontal overflow, `main#main` visible, skip link becomes visible and
  receives first Tab with a visible outline, labelled inputs, logical Tab order, single `h1`, all images
  have alt text, no console errors/exceptions/failed requests/4xx-5xx. UI login (customer and admin)
  succeeds; neither `localStorage` nor `sessionStorage` holds tokens or JWT-like values; only
  `csrftoken` is readable to JS (refresh stays HttpOnly).
- Throttle independence note: live segments shared one IP, so per-IP and per-email order/login
  independence is proven by the automated tests with overridden rates, not by the live sequence.
- Cleanup: scratch users/orders/carts deleted, book 23 stock restored, no extra books were persisted
  (rejected uploads never wrote rows or files), media dir empty, scratch scripts/screenshots removed,
  all servers stopped; DB restored to 30 books / 6 genres / 30 stock rows (10 each) / 6 statuses /
  0 users / 0 orders / 0 carts. The C# repository is untouched (its two modified appsettings files and
  one untracked image predate this work, mtimes 2025-08-24).

**Limitations / risks**
- Accessibility checks were a manual/automated-browser spot-check (WCAG 2.1 AA-oriented), not a full
  audit; no screen-reader or axe run (axe excluded by instruction).
- Rate limits use Django's per-process LocMemCache; multi-process deployments need a shared cache
  (pre-existing limitation, unchanged).
- Admin audit records are structured logs, not a database table (per instruction); retention/rotation
  depends on deployment logging.
- `/auth/refresh/` still requires CSRF (unchanged); the SPA now avoids calling it before a CSRF cookie
  exists. A stale refresh cookie without a CSRF cookie is treated as no session.
- `drf_spectacular` schema warnings (19 under `check --deploy`) are documentation-only and untouched.

---

## 5. Decision record

Full rationale in `MIGRATION_PLAN.md` §8.

| ID | Decision | Recorded value | Status |
|---|---|---|---|
| D1 | Currency & money precision | **INR (₹)**; original seeded prices unchanged, read as INR; `DECIMAL(10,2)`; no tax/shipping | **Confirmed** |
| D2 | First admin provisioning | `create_admin` command; no seeded admin/password | **Confirmed** |
| D3 | Email verification & SMTP | SMTP, email verification, and password reset outside the MVP | **Confirmed** |
| D4 | Cover image storage | Local dev / S3-compatible prod; 1 MB; JPG/JPEG/PNG/WEBP; Pillow validation | **Confirmed** |
| D5 | Catalog delete strategy | Archive books + `PROTECT`; genres blocked when referenced; never cascade into orders | **Confirmed** |
| D6 | JWT client storage | Access in memory; refresh in HttpOnly Secure SameSite=Lax cookie + CSRF | **Confirmed** |
| D7 | Identity extras scope | Email/password + profile + change password only | **Confirmed** |
| D8 | Live data migration | **No live data. Fresh MySQL; idempotent seed only; no users/passwords/carts/orders** | **Confirmed 2026-11-26** |
| D9 | Migrated passwords | No users migrated | **Not applicable** |
| D10 | Report definition | Paid only; exclude Cancelled/Returned/Refund; 7-day default; limit 5; no sales summary (R2 deferred) | **Confirmed** |
| D11 | Restock on cancel/return/refund | Restore once per order | **Confirmed** |
| D12 | Stock enforcement on cart | Yes, server-side; max 99/line; locked at checkout | **Confirmed** |
| D13 | Order status transitions | Pending → Shipped/Cancelled; Shipped → Delivered/Returned; Delivered → Returned; Returned → Refund; terminals Cancelled/Refund | **Confirmed** |
| D14 | Search & pagination | Title+author contains; genre exact; ordering allow-list; page 12, max 50 | **Confirmed** |
| D15 | Cart/order price policy | Snapshot at add; totals from `unit_price` | **Confirmed** |
| D16 | Password policy | Argon2id; min 12, max 128; block common passwords | **Confirmed** |

**Note:** All decisions were approved by the owner on 2026-11-26. Q1–Q5 resolutions are recorded in `MIGRATION_PLAN.md` §8.1. Deployment is local Windows development (venv + Django dev server, Vite dev server, local MySQL); container-based deployment was removed by owner decision (see §9).

---

## 6. Data policy and seed contract (D8 confirmed)

**Policy**
- Target is a **fresh MySQL 8 database**. No SQL Server data is imported.
- **Not migrated:** users, password hashes, carts, cart items, orders, order items, and uploaded image files.
- **Recreated by seed:** genres, catalog, stock, and order statuses — matching the original content.

**Seed content**
| Data | Quantity | Source content |
|---|---|---|
| Genres | 6 | Romance, Action, Thriller, Crime, SelfHelp, Programming |
| Books | 30 | The original 30 titles/authors/prices and genre assignment, preserved as-is (including duplicate titles across genres) |
| Stock | 1 row per seeded book | 10 units each |
| Order statuses | 6 | Pending, Shipped, Delivered, Cancelled, Returned, Refund (explicit IDs 1–6, stable codes) |
| Users / admin | 0 | First admin created separately via `create_admin` with a runtime-supplied password |
| Covers | 0 files | Seeded books have no cover; the UI uses the placeholder |

**Implementation:** `python manage.py seed_catalog` creates the genres, books and stock rows; the `orders.0002_seed_order_statuses` data migration creates the statuses. Idempotency and edit-preservation are verified in §4.2.

**Idempotency requirements**
1. Implemented as the `seed_catalog` management command with `--dry-run`; order statuses use a data migration. It is **not** executed automatically on every application start.
2. Uses stable keys — fixed IDs for seeded genres/books/statuses, or a dedicated unique `seed_key` — and `get_or_create` semantics.
3. Re-running must never duplicate rows and must never overwrite values an admin has since edited (only fill missing seed rows).
4. Test: run the command twice on a clean database; counts and data checksums are unchanged. Test: edit a seeded book, re-run, the edit is preserved.
5. Seed validation: exactly 6/30/6 counts, stock 10 for each seeded book, valid genre FKs, non-negative prices, no credentials, no placeholder passwords.

**Decommission note:** any credentials that ever existed in the original project (admin account, DB password) are not reused and should be rotated when the old system is retired.

---

## 7. Verification performed (analysis phase)

| Check | Result |
|---|---|
| Enumerated all controllers, models, DTOs, repositories, views, migrations | Done |
| Confirmed stored procedure definition and report filter logic | Done |
| Confirmed Identity configuration, role assignment at registration, seeding | Done |
| Confirmed upload limits/extension whitelist | Done |
| Confirmed authorization gaps (public report, mutating GETs) | Done |
| Confirmed database constraints/indexes/cascades | Done |
| Confirmed no tests and no client framework in the original | Done |
| Confirmed no live data will be migrated (owner decision D8) | Done |
| Confirmed original repository remains unmodified by this work | Done (only this workspace was written) |

Phase 1 and Phase 2 verification are recorded in §4.1 and §4.2.

---

## 8. How to update this file

1. Change a phase to **In progress** only when its first commit exists.
2. Change to **Complete** only when: migrations/tests pass, the phase's exit criteria in `MIGRATION_PLAN.md` §5 are met, and a manual walkthrough is recorded here.
3. Log every decision change in §5 (date + chosen option) and in the change log. Statuses are **Confirmed** or **N/A**; all D1–D16 were approved on 2026-11-26.
4. Record deviations from the plan and why.
5. Update the seed contract in §6 if the seed content or idempotency rules change.

---

## 9. Change log

| Date | Change | By |
|---|---|---|
| 2026-11-26 | Initial analysis completed; five planning documents created; no code written | Qoder |
| 2026-11-26 | D8 confirmed: fresh MySQL, seed only, no user/password/cart/order migration. D9 closed as N/A. Phase 11 marked N/A. D1–D7 and D10–D16 recorded as proposed (not approved). Seed contract and decision record added. | Qoder |
| 2026-11-26 | **All decisions finalized:** D1–D8 and D10–D16 approved as recorded; D9 N/A. Q1 INR/`DECIMAL(10,2)`, Q2 approve as recorded, Q3 no SMTP/verification/reset in MVP, Q4 top-five report only, Q5 JPG/JPEG/PNG/WEBP at 1 MB. Phase 0 marked Complete; API/DB/architecture docs aligned. No code written. | Qoder |
| 2026-11-26 | **Phase 1 implemented and verified:** backend and frontend scaffolds, env templates, README run instructions, 5 backend tests, 6 frontend tests, migration check, health endpoint against local MySQL, Vite dev server/proxy, lint, production build. Phase 1 marked Complete. | Qoder |
| 2026-11-26 | **Docker removed by owner decision:** deleted `docker-compose.yml`, `backend/Dockerfile`, `backend/.dockerignore`, `frontend/Dockerfile`, `frontend/.dockerignore`, `frontend/nginx.conf`, root `.env.example` (Compose-only), and the empty `docker/` directory; removed `gunicorn` from base requirements; rewrote `README.md` for Windows local development; updated `MIGRATION_PLAN.md` and `PROJECT_ARCHITECTURE.md`; re-ran all checks and tests successfully. Phase 2 not started. | Qoder |
| 2026-11-30 | **Phase 2 implemented and verified:** custom `accounts.User` and manager (`AUTH_USER_MODEL`); Genre, Book, Stock, Cart/CartItem, OrderStatus/Order/OrderItem models with PROTECT/CASCADE policies, checks, unique constraints, indexes and timestamps; admin registrations; migrations including status data migration and cart price constraint; idempotent `seed_catalog` and prompted-password `create_admin`; 46 new tests (51 total) pass; seed produces 6/30/30 and preserves admin edits on re-run; Ruff and Django checks clean. Phase 2 marked Complete; Phase 3 not started. | Qoder |
| 2026-12-01 | **Phase 3 implemented and verified:** seven auth endpoints (register/login/refresh/logout/me/profile/change-password) with SimpleJWT rotation + blacklist, HttpOnly refresh cookie + CSRF, Argon2id and D16 password policy, role permissions, auth throttling; frontend AuthContext/authService, login/register/profile/change-password UI, single-flight refresh, role-aware navigation; 41 new backend tests (92 total) and 34 new frontend tests (40 total) pass; 14-step live API smoke and browser walkthrough pass; A6 path corrected to `/auth/profile/` in API_PLAN. Phase 3 marked Complete; Phase 4 not started. | Qoder |
| 2026-12-01 | **Phase 4 implemented and verified (backend):** public genre/book list and detail with search/genre/stock filters, allow-listed ordering and 12/50 pagination; admin genre CRUD (409 `genre_in_use` when referenced) and admin book create/update with D4 image validation (type/format/1 MB/6000 px, UUID names, EXIF stripped); archive-only book deletion; `IsAdminRole` + `admin_write` throttling; 48 new API tests (140 total) pass; live curl smoke of all flows passes and dev data was restored; no model, migration or frontend changes. Phase 4 marked Complete; Phase 5 not started. | Qoder |
| 2026-12-01 | **Phase 5 implemented and verified (backend):** cart endpoints C1–C5 (get/clear, add/increment, absolute quantity update, idempotent line removal) with lazy cart creation, per-user isolation, 1–99 quantity bounds, server-side stock enforcement (409 `insufficient_stock`), archived/unknown book rejection, price snapshots that are never silently rewritten, Decimal totals, and `select_for_update` row locking; 17 new tests (157 total) pass; live curl smoke passes and dev data was restored; no model, migration or frontend changes. Phase 5 marked Complete; Phase 6 not started. | Qoder |
| 2026-12-01 | **Phase 6 implemented and verified (backend):** checkout O1 + customer order history/detail O2–O3 with a single atomic transaction, cart and deterministic stock row locks, overselling prevention (threaded concurrency test), full rollback on failure, cart cleared only on success, title/author/price snapshots, Decimal totals, client-supplied paid/status fields ignored, ONLINE orders unpaid, unique `ORD-YYYYMMDD-NNNNNN` numbers, owner/admin-scoped reads; 26 new tests (183 total) pass; 30-check live smoke passes and dev data was restored; no model, migration or frontend changes; D11 restocking and D13 transitions deferred to Phase 7. Phase 6 marked Complete; Phase 7 not started. | Qoder |
| 2026-12-01 | **Phase 7 implemented and verified (backend):** admin order list/detail/status/payment/status-catalog (AO1–AO5) with strict admin permissions, D13 transition map enforced under order row locks (409 `invalid_status_transition` with allowed moves), reusable D11 exactly-once restock service (`restocked_at` guard, locked stock rows, same-transaction rollback, concurrency-safe), log-based audit, and the D10 top-selling report R1 (paid-only, Cancelled/Returned/Refund excluded, 7-day default, limit 1–50); 99 new tests (282 total) pass incl. threaded concurrency and rollback tests; 27-check live smoke passes and dev data was restored; no model, migration or frontend changes; no new idempotency mechanism. Phase 7 marked Complete (R1 backend pulled forward from Phase 9); Phase 8 not started. | Qoder |
| 2026-12-01 | **Phase 7 follow-up (owner review):** investigated D11 missing-stock-row skip; DEL-10 scopes "absent = 0" to inventory reads while S3/IM10 sanction row creation, so `restock_order()` now recreates a missing Stock row inside the transaction and restores the purchased quantity (no rule change, no migration); 6 new tests + 1 replaced, full suite 287 passed, live check passed and dev data restored; see §4.8. Awaiting owner approval. | Qoder |
| 2026-12-02 | **Phase 8 implemented and verified:** admin inventory S1–S3 (`/admin/stock/` list with search/strict `low_stock`/pagination, virtual-zero detail, absolute PUT 0–1,000,000 with book-then-stock locking, archived books included, admin-only) and IM10 zero-row creation on admin book create; first frontend admin data page at `/admin/inventory` (debounced search, pagination, inline editing, loading/empty/error/success states, sidebar link); 38 new backend tests (325 total) and 11 new frontend tests (51 total) pass; ruff/lint/build clean; 31-check live smoke including the stock-0 → set-5 → checkout-to-4 flow passes and dev data was restored; no model, migration, checkout/cart/restock or C# changes. Phase 8 marked Complete; Phase 9 not started. | Qoder |
| 2026-12-04 | **Phase 9 implemented and verified (frontend only):** React reports page at `/admin/reports` (date filter seeded from the server-returned default range, Apply, empty/loading/error+retry states, book title/cover/author/units) with `reportService.js`, route and sidebar link; Phase 7 R1 backend left unchanged; 7 new frontend tests (58 total) pass, lint/build clean; backend regression 325 passed with ruff/check/makemigrations clean; 16/16 live checks and a hand-written SQL cross-check on isolated MySQL 3307 matched exactly; browser walkthrough passed and the seeded state was restored; no backend, model, migration, decision or C# changes. Phase 9 marked Complete; Phase 10 not started. | Qoder |
| 2026-12-07 | **Phase 10 implemented and verified; awaiting owner review:** permission matrix (36), security headers/CORS (6), error envelope (8), throttling (9), admin audit logging (5), cover-image security (12) = 76 new backend tests (**401 total**); order POST 60/min per user and login per-email throttle added; generic 500/404 JSON envelopes; cover validation ordering fixed; structured admin audit logs (no model/migration); responsive layouts + skip links + focus-visible + status semantics; client refresh gate removes the anonymous-load 403; pip-audit clean; npm audit 2→0 after transitive dev fixes; frontend 61 tests + lint/build clean; `check --deploy` shows no security warnings (19 drf-spectacular schema warnings only); live: 31/31 functional, order #61/login #11/admin #121 → 429, generic 500 verified with MySQL stopped; headless-Chrome audit 66/66 at 360/768/1280 with no token leakage; dev data restored, servers stopped, C# untouched. **Not marked Complete — owner approval pending.** | Qoder |
| 2026-12-07 | **Phase 10 follow-up (owner-approved audit correction):** targeted review found order status/payment used ad-hoc `apps.orders.services` lines; both now emit `log_admin_action` events (`order.status_change` with `from_status`/`to_status`; `order.payment_update` with `outcome=success|unchanged` and resulting `is_paid`), success events via `transaction.on_commit()`, rejected transitions logged before raising (`outcome=rejected reason=invalid_transition requested=… from_status=…`) so rollback does not suppress them; restock operational log kept, no duplicate audit; 5 new tests and the 2 order audit tests rewritten to exact `apps.audit` assertions (no substrings); full suite **406 passed**, ruff/check/makemigrations clean; no model/migration/frontend/D1–D16/C# changes. Frontend results remain applicable (no frontend edits). Still awaiting final Phase 10 review. | Qoder |
| 2026-12-08 → 2026-12-11 | **Post-Phase-10 UI delivery recorded retroactively (see §10):** frontend UI rebuild Steps 1–6 recorded on 2026-12-08 with 107 frontend tests; subsequent work completed the customer cart/checkout/order screens and the admin books/genres/orders screens, added the admin book read API, and fixed multipart cover uploads. Latest recorded frontend suite **279/279 (34 files)**, ESLint clean, production build successful. No D1–D16, model, or migration changes; no deployment or payment gateway. | Qoder |
| 2026-12-11 | **Documentation refresh (documentation only):** rebuilt `README.md` (20 sections, verified API/DB/feature inventory); corrected stale status headers in `PROJECT_ARCHITECTURE.md`, `MIGRATION_PLAN.md`, and `DEVELOPMENT_PROGRESS.md`; clarified `DATABASE_DESIGN.md` DEL-10 to match IM10/restock behaviour. D1–D16, earlier phase records, seeds, and all application code were left unchanged. Backend tests were not run during this task; the MySQL/Django/Vite services were not started. | Qoder |

---

## 10. Post-Phase-10 delivery record (recorded 2026-12-11)

This section is appended after the Phase 1–10 records and does not rewrite them. It records work
that happened after the 2026-12-07 Phase 10 entry, reconstructed from the repository state and the
latest recorded test runs during the 2026-12-11 documentation refresh. It is not a claim that this
documentation task performed those deliveries. Backend tests were **not** re-run during the
documentation refresh.

### 10.1 Frontend UI completion

- The UI rebuild's Steps 1–6 were recorded on 2026-12-08 (107 frontend tests at that point).
- Subsequent delivery completed the screens that earlier records marked as deferred: customer cart,
  checkout, order confirmation, order history and order detail; admin books (list, create, edit,
  archive, cover upload), genres, and orders (list, detail, status, payment).
- Route guards and layouts are in place: `ProtectedRoute` for customer screens, `AdminRoute` +
  `AdminLayout` for `/admin/*`, and the store layout with a cart badge and auth-aware navigation.
- State handling: in-memory access token with silent refresh bootstrap (`AuthContext`), serialized
  cart mutations (`CartContext`), and toast notifications (`ToastContext`).

### 10.2 Admin book read API

The admin book endpoints gained read support for the edit UI:

- `GET /api/v1/admin/books/` — paginated list of active **and archived** books with `search`,
  `genre`, and `is_active`.
- `GET /api/v1/admin/books/{id}/` — full book detail (including `is_active`) for the edit form.

These are read-only additions on existing views; no model or migration changed. All UI features
continue to run against the same D1–D16 rules.

### 10.3 Multipart cover-upload fix

A post-delivery end-to-end audit found that admin cover uploads sent JSON instead of multipart:
the shared Axios client set a global `Content-Type: application/json`, so `FormData` files arrived
as empty objects. The fix in `frontend/src/api/client.js` removes that header for `FormData`
requests so the browser supplies the multipart boundary. Five regression tests cover create,
replace, preserve-on-omit, invalid-file handling, and JSON requests staying JSON. The backend D4
validation code was not changed.

### 10.4 Verification snapshot

| Check | Result | Basis |
|---|---|---|
| Frontend suite | **279/279 passed** across 34 files | Latest recorded full run after the multipart fix |
| Frontend lint | ESLint clean | Latest recorded run |
| Frontend build | Production build successful | Latest recorded run |
| Backend suite | **406 passed** | Last recorded full run (2026-12-07); later test modules (e.g. `test_admin_book_read_api.py`) were verified in their delivery, but the suite was not re-run during the documentation refresh |
| Backend lint/checks | Ruff, `manage.py check`, `makemigrations --check` clean | Last recorded 2026-12-07 |

### 10.5 Still deferred

- Deployment/hosting, CI, and a live demo (the Phase 12 preflight recorded the project as **not
  production-ready**; that assessment is unchanged).
- A live payment gateway. `ONLINE` remains a recorded payment method; payment is marked manually
  by an administrator.
- Email verification, password reset, and notifications; sales-summary dashboard; checkout
  idempotency keys; committed screenshots; customer-initiated cancellation.
