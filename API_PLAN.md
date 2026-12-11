# API_PLAN

**Status:** Authentication (A1–A7), catalog (G1–G4, B1–B5), cart (C1–C5), customer checkout/orders (O1–O3), admin order operations (AO1–AO5), the top-selling report (R1) and inventory (S1–S3) implemented and verified 2026-12-02 (Phases 3–8); the Phase 9 React reports page was implemented and verified 2026-12-04 (R1 backend unchanged).
**Decisions:** D1–D16 finalized 2026-11-26 (see `MIGRATION_PLAN.md` §8); this plan reflects them.
**Base URL:** `/api/v1`
**Auth:** JWT via `Authorization: Bearer <access>` (SimpleJWT); refresh token in the HttpOnly cookie defined in A3 (D6).
**Format:** JSON; admin book create/update use `multipart/form-data` for the cover. All money is **INR**, serialized as a 2-dp decimal string.

---

## 1. Conventions

### 1.1 Permission labels

| Label | Rule |
|---|---|
| Public | `AllowAny` |
| Auth | `IsAuthenticated` (any role) |
| Admin | `IsAuthenticated` + `user.role == ADMIN` |
| Owner/Admin | `IsAuthenticated` + object owner or `ADMIN` |

### 1.2 Response shapes

- Single object: the resource object.
- List: `{ "count": 42, "next": "...", "previous": null, "results": [ ... ] }` (`page`, `page_size` ≤ 50).
- Errors:
  ```json
  { "detail": "Only 2 item(s) available in stock.", "code": "insufficient_stock",
    "fields": { "quantity": ["Requested 5, available 2."] } }
  ```
  `fields` is present only for serializer validation errors. Every error body carries `detail` and
  `code`. Unknown objects return a generic `{"detail": "Not found.", "code": "not_found"}` — model
  names are never echoed. Any unhandled exception returns
  `500 {"detail": "An internal server error occurred.", "code": "server_error"}` and the exception is
  logged server-side; response bodies never contain stack traces, SQL or credentials.
- Dates: ISO-8601 UTC (`2026-11-26T10:15:00Z`). Money: **INR**, decimal string with 2 dp (`"19.99"`). Clients render `₹`; the API never sends floats.
- All list endpoints support `page`, `page_size`; admin lists additionally support `search`.
- IDs are integers. Images are returned as absolute URLs (`cover_image`) and may be `null`.

### 1.3 Status codes used

| Code | Meaning |
|---|---|
| 200/201/204 | OK / created / deleted (or 200 with body for delete) |
| 400 | Validation error|
| 401 | Missing/expired token (client should refresh once, then logout) |
| 403 | Authenticated but wrong role / not owner |
| 404 | Not found (including objects the user may not see) |
| 409 | Business conflict (empty cart, insufficient stock, invalid status transition) |
| 429 | Throttled |
| 500 | Unhandled (generic message only) |

### 1.4 Throttling

| Scope | Limit | Key |
|---|---|---|
| `auth` (register, login, change-password) | 10/min | client IP |
| `login_email` (login only, independent of `auth`) | 10/min | SHA-256 of the normalized (trimmed, lower-cased) email — no raw email in cache keys or logs |
| `cart` | 60/min | authenticated user |
| `order` (only non-safe methods, i.e. `POST /orders/`) | 60/min | authenticated user |
| `admin_write` | 120/min | authenticated admin user |
| `anon` (global default) | 100/min | client IP |

Exceeding a limit returns `429 {"detail": "Request was throttled. Expected available in N seconds.",
"code": "throttled"}`. Login is limited independently per IP and per email; order creation is limited
per user, while `GET /orders/` is not throttled by the `order` scope.

---

## 2. Endpoint summary

| # | Method | URL | Purpose | Access |
|---|---|---|---|---|
| A1 | POST | `/auth/register` | Create customer account | Public |
| A2 | POST | `/auth/login` | Obtain access/refresh tokens | Public |
| A3 | POST | `/auth/refresh` | Rotate refresh → new access | Public (refresh cookie + CSRF) |
| A4 | POST | `/auth/logout` | Blacklist refresh token | Auth (refresh cookie + CSRF) |
| A5 | GET | `/auth/me` | Current profile + role | Auth |
| A6 | PATCH | `/auth/profile` | Update name/phone | Auth |
| A7 | POST | `/auth/change-password` | Change password (requires current) | Auth |
| G1 | GET | `/genres` | List genres | Public |
| G2 | POST | `/admin/genres` | Create genre | Admin |
| G3 | PUT | `/admin/genres/{id}` | Update genre | Admin |
| G4 | DELETE | `/admin/genres/{id}` | Delete genre (409 if books exist — D5) | Admin |
| B1 | GET | `/books` | List/search/filter books | Public |
| B2 | GET | `/books/{id}` | Book detail incl. stock quantity | Public |
| B3 | POST | `/admin/books` | Create book (+ optional cover) | Admin |
| B4 | PUT | `/admin/books/{id}` | Update book (+ optional replacement cover) | Admin |
| B5 | DELETE | `/admin/books/{id}` | Delete/archive book (decision D5) | Admin |
| C1 | GET | `/cart` | Current cart with lines + totals + item count | Auth |
| C2 | POST | `/cart/items` | Add book to cart | Auth |
| C3 | PATCH | `/cart/items/{book_id}` | Set line quantity | Auth |
| C4 | DELETE | `/cart/items/{book_id}` | Remove line | Auth |
| C5 | DELETE | `/cart` | Clear cart | Auth |
| O1 | POST | `/orders` | Checkout current cart | Auth |
| O2 | GET | `/orders` | My orders (paginated) | Auth |
| O3 | GET | `/orders/{id}` | My order detail | Owner/Admin |
| AO1 | GET | `/admin/orders` | All orders (filter/search/paginate) | Admin |
| AO2 | GET | `/admin/orders/{id}` | Any order detail | Admin |
| AO3 | PATCH | `/admin/orders/{id}/status` | Change order status | Admin |
| AO4 | PATCH | `/admin/orders/{id}/payment` | Set/toggle payment status | Admin |
| AO5 | GET | `/admin/order-statuses` | Status catalog | Admin |
| S1 | GET | `/admin/stock` | Stock list with search | Admin |
| S2 | GET | `/admin/stock/{book_id}` | Stock for one book | Admin |
| S3 | PUT | `/admin/stock/{book_id}` | Set absolute stock quantity (creates row if absent) | Admin |
| R1 | GET | `/admin/reports/top-selling` | Top-N selling books by date | Admin |
| M1 | GET | `/health` | Liveness/readiness | Public |
| M2 | GET | `/schema` | OpenAPI (dev only, optional) | Dev/Admin |

> Original parity notes: the original has no book-detail page, no cart clear, no stock-detail endpoint, no sales summary, and no cancellation workflow. **Deferred by decision:** password reset A8/A9 and sales summary R2 are out of the MVP (D3, D10); M2 (OpenAPI docs) stays dev-only/optional. No SMTP-backed endpoints exist anywhere in this API.
>
> **Later addition (Phase 13A, recorded 2026-12-11):** `GET /admin/books/` (paginated, active + archived, `search`/`genre`) and `GET /admin/books/{id}/` were added for the admin edit UI. They are documented in `README.md` §10.5; the Phase 4 notes below describe the state before this addition.

---

## 3. Authentication

### A1 `POST /auth/register` — Public

```json
{ "email": "jane@example.com", "password": "Str0ng-Passphrase", "full_name": "Jane Doe" }
```

Validation: valid unique email (≤254, stored lower-case); password 12–128 characters, checked against a common/breached-password list, hashed with Argon2id (D16); `full_name` optional (≤150).

`201` (sets the `refresh` HttpOnly cookie and a readable `csrftoken` cookie):
```json
{
  "user": { "id": 12, "email": "jane@example.com", "full_name": "Jane Doe", "role": "CUSTOMER" },
  "access": "<jwt>"
}
```

`400` duplicate email → `{ "fields": { "email": ["An account with this email already exists."] } }`.

No email verification: the account is active immediately, the request returns tokens, and no email is sent (D3). There is no resend-verification endpoint.

### A2 `POST /auth/login` — Public

```json
{ "email": "jane@example.com", "password": "..." }
```
`200`: `{ "access": "...", "user": { ... } }` with the `refresh` HttpOnly cookie set and the `csrftoken` cookie issued (D6).
`401`: generic `"Invalid email or password."` (never reveal which field failed). Throttled per §1.4.

### A3 `POST /auth/refresh` — Public

Reads the refresh token from the `refresh` HttpOnly, Secure, SameSite=Lax cookie (D6) and requires the `X-CSRFToken` header; a JSON body token is not accepted. `200`: `{ "access": "..." }` plus a rotated `refresh` cookie. The old refresh is blacklisted; reuse of a rotated token → `401` and the whole family is revoked.

### A4 `POST /auth/logout` — Auth

Reads the refresh cookie, blacklists it, and clears the cookie (requires CSRF header). `204`.

### A5 `GET /auth/me` — Auth

```json
{ "id": 12, "email": "jane@example.com", "full_name": "Jane Doe",
  "phone_number": null, "role": "CUSTOMER", "date_joined": "2026-11-20T09:00:00Z" }
```

### A6 `PATCH /auth/profile` — Auth

`{ "full_name": "...", "phone_number": "+91..." }` → `200` updated profile. Email is **immutable** in the MVP (changing it would need verification — D3); sending `email` or `role` → `400`.

### A7 `POST /auth/change-password` — Auth

`{ "current_password": "...", "new_password": "..." }` → `200 { "detail": "Password updated." }`. `400` wrong current password / policy failure (D16). All refresh tokens for the user are blacklisted and the current session must re-authenticate.

> **Password reset (A8/A9) is out of the MVP** (D3 — no SMTP). No reset request/confirm endpoints, tokens, or email templates are built. If it is added later it must be non-enumerating and throttled.

**Implementation notes (Phase 3, verified 2026-12-01)**
- URLs carry trailing slashes in the running API (`/api/v1/auth/register/`, …); the paths above omit them for readability.
- Refresh cookie: name `refresh`, `HttpOnly`, `SameSite=Lax`, `Path=/api/v1/auth/`, `Max-Age` = 7 days; `Secure` in production, overridable via `REFRESH_COOKIE_SECURE` for plain-HTTP local dev. Login/register/refresh also issue the readable `csrftoken` cookie.
- `refresh` and `logout` require the `X-CSRFToken` header matching the `csrftoken` cookie (DRF views are CSRF-exempt, so these two views enforce it explicitly); missing/invalid → `403`.
- Every issued refresh token is tracked as an `OutstandingToken`; reuse of a rotated token blacklists **all** of the user's outstanding tokens (family revocation). Change-password does the same and clears the cookie.
- Throttling: `register`, `login`, `change-password` use scope `auth` (10/min per IP). `login` additionally uses scope `login_email` (10/min per normalized-email hash) so repeated failures against one account are limited even when the IP changes; the primary `auth` scope still applies. Login failures stay generic, so neither limiter enables account enumeration.
- Profile PATCH rejects `email`, `role`, `password`, `is_active`, `is_staff`, `is_superuser`, `groups`, `user_permissions`, `id`, `last_login`, `date_joined` with `400` field errors.

---

## 4. Genres

### G1 `GET /genres` — Public
`200`: `[ { "id": 1, "name": "Romance", "book_count": 5 } ]` (unpaginated is acceptable for a small taxonomy; include `book_count` to power filters).

### G2 `POST /admin/genres` — Admin
`{ "name": "Science Fiction" }` → `201 { "id": 7, "name": "Science Fiction" }`. `400` duplicate/blank/over 40 chars.

### G3 `PUT /admin/genres/{id}` — Admin
Same body → `200`. `404` unknown id.

### G4 `DELETE /admin/genres/{id}` — Admin
`204`. If any book references it: `409 { "detail": "Genre has books.", "code": "genre_in_use" }` (D5; the original cascaded, destroying catalog and order history). Genres are not archived.

**Implementation notes (Phase 4, verified 2026-12-01)**
- Paths use trailing slashes in the running API: `GET /genres/`, `POST /admin/genres/`, `PUT|DELETE /admin/genres/{id}/`.
- G1 is unpaginated and ordered by `name`; `book_count` counts **active** books only so it matches what the public catalog filter returns.
- Admin create/update accept `{ "name": "..." }` (1–40 chars, unique). Duplicate → `400` with `"fields": {"name": ["A genre with this name already exists."]}`; blank/over-length use standard field messages.
- Admin endpoints require the `ADMIN` role (`IsAdminRole`): customers get `403`, anonymous callers `401`. Writes are throttled under scope `admin_write` (120/min).
- There is no admin `GET` on these paths (not part of this phase); `GET /admin/genres/{id}/` returns `405`.

---

## 5. Books

### B1 `GET /books` — Public

Query parameters:

| Param | Type | Default | Behaviour |
|---|---|---|---|
| `search` | string | — | Case-insensitive **contains** on title **and** author (`icontains`, OR); inactive books always excluded — D14 |
| `genre` | int | — | Genre id filter; invalid/unknown → empty result |
| `in_stock` | bool | — | Optional: only books with quantity > 0 |
| `ordering` | string | `title` | `title`, `-title`, `price`, `-price`, `created_at` (allow-list only) |
| `page` / `page_size` | int | 1 / 12 | Page size cap 50 |

`200`:
```json
{
  "count": 30, "next": "http://localhost:8000/api/v1/books?page=2", "previous": null,
  "results": [
    { "id": 1, "title": "Pride and Prejudice", "author": "Jane Austen",
      "price": "12.99", "cover_image": null, "genre": { "id": 1, "name": "Romance" },
      "stock_quantity": 10, "in_stock": true }
  ]
}
```

### B2 `GET /books/{id}` — Public
`200`: same object plus `created_at`, `updated_at`. `404` if missing or inactive.

### B3 `POST /admin/books` — Admin, `multipart/form-data`

| Field | Type | Rules |
|---|---|---|
| `title` | text | required, ≤200 |
| `author` | text | required, ≤150 |
| `price` | decimal | required, ≥0, ≤ 99999999.99, 2 dp |
| `genre` | int | required, must exist |
| `cover_image` | file | optional; **JPG, JPEG, PNG, WEBP**; ≤1 MB; validated via Pillow; server-generated filename (D4) |

`201` book object. `400` field errors (e.g. `"cover_image": ["Unsupported image type."]`). Cover is processed and stored before the DB row is committed; orphan files are removed on failure (transaction + cleanup).

### B4 `PUT /admin/books/{id}` — Admin, multipart
Full update of the same fields; `cover_image` optional — when supplied, the old file is deleted **after** the DB update succeeds. Response `200`.

### B5 `DELETE /admin/books/{id}` — Admin
Recommended: soft retire (`is_active=false`, hidden from public catalog) `200 { "detail": "Book archived." }`. Hard delete is only allowed when no order items reference the book; otherwise `409 book_in_use` (decision D5). Cart lines for the book are removed.

**Implementation notes (Phase 4, verified 2026-12-01)**
- Paths: `GET /books/`, `GET /books/{id}/` (public); `POST /admin/books/`, `PUT|DELETE /admin/books/{id}/` (ADMIN role only; scope `admin_write`).
- B5 is implemented as **archive only**: no code path hard-deletes a book, so `book_in_use` is not reachable in this phase and carts are untouched. Archiving an already-archived book returns `200` again (idempotent). Archived rows stay visible to admin `PUT`/`DELETE` (404 only for unknown ids) but are excluded from B1/B2 and from genre `book_count`.
- B1: `search` is an `icontains` OR over title/author; `genre` accepts any integer (unknown → empty result, non-numeric → empty result); `in_stock` recognizes `true`/`1`/`false`/`0` and ignores other values; `ordering` outside the allow-list silently falls back to `title` (non-title orderings get a `title` tiebreak). Default page 12, `page_size` capped at 50.
- Prices serialize as 2-dp strings (`"12.99"`); `cover_image` is an absolute URL (`http://host/media/books/<uuid>.<ext>`) or `null`; `stock_quantity` is `0` when no stock row exists and `in_stock` is `stock_quantity > 0`.
- Image validation (D4, MIGRATION_PLAN §4.5): extension allow-list **and** Pillow-verified format (JPEG/PNG/WEBP), 1 MB cap checked before parsing, max 6000 px per side, server-generated UUID filename, EXIF/metadata stripped by re-encoding. Invalid uploads return `400` field errors (`"Unsupported image type."`, `"Image file is too large (maximum 1 MB)."`, dimension message, or Django's invalid-image message). Files are written before the DB row; a failed DB write removes the new file, and a replaced cover is deleted only after the update succeeds.
- B3/B4 responses use the B2 shape (adds `created_at`/`updated_at`); PUT is a full update (`author`, `price`, `genre` required; `cover_image` optional — when omitted the existing cover is kept). There is no admin `GET` on `/admin/books/{id}/` **in Phase 4** (`405` at that time). **Updated later (Phase 13A):** admin `GET /admin/books/` and `GET /admin/books/{id}/` now exist and include `is_active`; see `README.md` §10.5.

---

## 6. Cart (all Auth)

### C1 `GET /cart`

```json
{
  "id": 4,
  "items": [
    { "id": 9, "book": { "id": 1, "title": "Pride and Prejudice", "author": "Jane Austen",
        "price": "12.99", "cover_image": null, "genre_name": "Romance" },
      "quantity": 2, "unit_price": "12.99", "line_total": "25.98",
      "stock_quantity": 10, "can_increment": true }
  ],
  "item_count": 1,
  "total_quantity": 2,
  "subtotal": "25.98"
}
```
`item_count` = distinct lines (matches original badge). Empty cart → `items: []`, zeros. Cart row is created lazily on first add, not on GET (or return a virtual empty cart).

### C2 `POST /cart/items` — Auth

```json
{ "book_id": 1, "quantity": 1 }
```
- Validates book exists/active; `quantity` 1–99; new line uses the book's current price.
- Existing line: increments; resulting quantity must be ≤ available stock and ≤ 99 (D12, enforced server-side).
- `201` with line object + updated cart summary; or `200` if incremented. Recommended: return the whole cart for one round trip.
- `409 insufficient_stock`: `{ "detail": "Only 3 item(s) available.", "code": "insufficient_stock", "fields": { "quantity": ["Requested 4, available 3."] } }`
- Original checked stock only in the UI; the rebuild enforces it at add (D12).

### C3 `PATCH /cart/items/{book_id}` — Auth
`{ "quantity": 3 }` — absolute value, 1–99 and ≤ stock (D12). Returns `200` with the updated cart body. `quantity = 0` → `400` (use DELETE). `404` line not in cart.

### C4 `DELETE /cart/items/{book_id}` — Auth
`200` updated cart. Idempotent: already-removed line → `200` unchanged (or `404`; recommend idempotent `200`).

### C5 `DELETE /cart` — Auth
Clears all lines, returns empty cart. Not in original; trivial and useful.

**Concurrency:** wrap add/update in a transaction; `select_for_update` the line (and optionally stock) to prevent lost updates.

**Implementation notes (Phase 5, verified 2026-12-01)**
- Paths: `GET|DELETE /cart/`, `POST /cart/items/`, `PATCH|DELETE /cart/items/{book_id}/`. All require authentication (any role); every query is scoped to the caller's own cart, so another customer's lines are invisible (`PATCH` → `404`, `DELETE` → no-op `200`). Throttled under scope `cart` (60/min per authenticated user).
- Cart creation is lazy: `GET` returns a virtual cart (`id: null`, empty items, zero totals) and does not create a row. The first successful add creates the cart. `DELETE /cart` on a user without a cart also returns the virtual empty cart.
- `POST /cart/items` accepts `book_id` plus optional `quantity` (default `1`); `201` when a line is created, `200` when an existing line is incremented. The response is always the full C1 body, so the UI needs one round trip.
- `unit_price` is the book's price at the moment the line is created and is **never** rewritten by increments or `PATCH` (D15). The embedded `book.price` always shows the current catalog price, so the two can differ after an admin edit.
- Quantity must be 1–99 (`400` field error; `PATCH 0` → `400`, use `DELETE`). Stock is checked server-side against the resulting quantity: exceeding stock returns `409 {"detail": "Only N item(s) available.", "code": "insufficient_stock", "fields": {"quantity": ["Requested X, available N."]}}`; a missing stock row counts as 0. Incrementing past 99 returns `400` (`"Maximum 99 per line."`).
- Archived books cannot be added (`400`, `"fields": {"book_id": ["Book is not available."]}`); unknown book ids get the same error. Lines added before a book was archived remain in the cart and can still be updated/removed (limited by current stock).
- Totals: `line_total = unit_price × quantity`, `subtotal` summed with `Decimal`, `total_quantity` summed, `item_count` = number of lines; all money serialized as 2-dp strings (D1). `can_increment` is `quantity < min(stock_quantity, 99)`.
- Concurrency: add/update run in `transaction.atomic()`; the cart row is locked (`select_for_update`) then the line row, so concurrent increments serialize instead of lost-updating. The unique `(cart, book)` constraint backs `update_or_create`-style race safety.

---

## 7. Orders (customer)

### O1 `POST /orders` — Auth (checkout)

```json
{
  "customer_name": "Jane Doe",
  "customer_email": "jane@example.com",
  "customer_phone": "9876543210",
  "shipping_address": "12 Main Street, Springfield",
  "payment_method": "COD"
}
```
Rules (mirrors `DoCheckout`):
1. Cart must have ≥1 line.
2. Every book must have stock ≥ line quantity; stock rows are locked (`select_for_update`) in a deterministic order (by `book_id`) to avoid deadlocks.
3. Create `Order` (status Pending, `is_paid=false`), copy lines into `OrderItem` with title/author/price snapshots.
4. Decrement stock; delete cart lines.
5. All in one atomic transaction.

`201`:
```json
{
  "id": 101, "order_number": "ORD-20261126-000101",
  "status": { "id": 1, "name": "Pending", "code": "PENDING" },
  "is_paid": false, "payment_method": "COD",
  "created_at": "2026-11-26T10:30:00Z",
  "subtotal": "38.97",
  "items": [ { "book_id": 1, "book_title": "Pride and Prejudice", "book_author": "Jane Austen",
               "quantity": 3, "unit_price": "12.99", "line_total": "38.97" } ]
}
```
`400 cart_empty`; `409 insufficient_stock` including per-book availability; `404 book_unavailable` if a book was retired after being added.

**Idempotency (recommended):** accept an `Idempotency-Key` header or client-generated `request_id` unique per user to prevent double-submit duplicates.

### O2 `GET /orders` — Auth
Paginated, newest first. Includes status, totals, item count; line items embedded or summary-only (recommend summary + detail endpoint).

### O3 `GET /orders/{id}` — Owner/Admin
Full order incl. items and snapshots. Non-owner → `404` (do not leak existence).

**Implementation notes (Phase 6, verified 2026-12-01)**
- Paths: `POST|GET /orders/`, `GET /orders/{id}/`. All require authentication. `POST /orders/` is throttled under scope `order` (60/min per authenticated user, implemented 2026-12-07); `GET` endpoints are not limited by that scope (the global authenticated default still applies). No customer write endpoints exist — `PATCH|PUT|DELETE /orders/{id}/` → `405`. Admin order management (AO1–AO3) remains Phase 7.
- Checkout (`apps/orders/services.py::checkout`) runs in one `transaction.atomic()`: lock the caller's cart row (`select_for_update`) → load lines ordered by `book_id` → reject missing/archived books (`404 book_unavailable`) → lock `Stock` rows with `select_for_update().order_by("book_id")` (deterministic order, deadlock-free) → any shortage aborts with `409` and rolls everything back → create `Order` (status Pending, `is_paid=false`) → `bulk_create` `OrderItem` snapshots → decrement stock → hard-delete the cart row (DATABASE_DESIGN §2.6). Stock is deducted only on full success.
- Error bodies: `400 {"detail": "Cart is empty.", "code": "cart_empty"}`; `404 {"detail": "A book in your cart is no longer available.", "code": "book_unavailable"}`; `409 {"detail": "Insufficient stock.", "code": "insufficient_stock", "fields": {"items": [{"book_id": N, "requested": X, "available": Y}]}}` (missing stock row counts as 0).
- Nothing price/identity-related is taken from the client: `unit_price` comes from `CartItem.unit_price` (the D15 add-time snapshot), `book_title`/`book_author` from the current `Book` row, totals are `Decimal` sums of `unit_price × quantity` serialized as 2-dp strings, and the order owner is always `request.user`. The body accepts only `customer_name`, `customer_email`, `customer_phone`, `shipping_address`, `payment_method` (`COD|ONLINE`); unknown keys such as `is_paid`, `paid_at`, `status` are ignored. `ONLINE` orders are created unpaid — no gateway integration exists (D3-era deferral); `paid_at`/`restocked_at` stay `null` and are not exposed in the payload.
- Order numbers: `ORD-{created_at:%Y%m%d}-{pk:06d}`, assigned inside the transaction via a temporary unique placeholder, so they are collision-free and match the plan's example format.
- Double-submit protection: the cart row lock plus cart deletion mean a second concurrent submit sees an empty cart → `400 cart_empty` (verified by a threaded two-buyer concurrency test). The recommended `Idempotency-Key` header is **not** implemented — the plan marks it optional and defines no storage for it; flagged for a future decision.
- O2 list is summary-only (no embedded items), newest first (`-created_at, -id`), `StandardPagination` (12/page, cap 50). `subtotal`, `item_count`, `total_quantity` come from queryset annotations, not per-row Python loops.
- O3 detail adds the customer/shipping fields to the summary plus full `items`. Queryset is scoped to the caller unless the caller has the Admin role (plan says "Owner/Admin"); non-owner → `404`.

---

## 8. Orders (admin)

### AO1 `GET /admin/orders` — Admin

| Param | Behaviour |
|---|---|
| `status` | status code/id filter |
| `is_paid` | `true`/`false` |
| `search` | order number, customer name/email/phone |
| `date_from`, `date_to` | inclusive created_at filters (UTC dates) |
| `page`, `page_size` | pagination |

`200` paginated orders with status and totals (not full lines unless `expand=items`).

### AO2 `GET /admin/orders/{id}` — Admin
Full detail; the replacement for the Bootstrap modal.

### AO3 `PATCH /admin/orders/{id}/status` — Admin

```json
{ "status": "SHIPPED" }
```
- Original allowed any → any. The rebuild enforces the D13 transition map; an invalid move → `409 invalid_status_transition` with `allowed: ["DELIVERED","RETURNED"]`.
- On transition to Cancelled/Returned/Refund, stock is restored **exactly once** atomically (D11; an `order.restocked_at` timestamp guards re-entry).
- `200` updated order. Audit the change (admin id, from/to, timestamp).

### AO4 `PATCH /admin/orders/{id}/payment` — Admin

Body `{ "is_paid": true }` (explicit value is safer than a toggle; the UI can send the inverse of the current value). Sets `paid_at` when true. `200` updated order. Audit the change.

### AO5 `GET /admin/order-statuses` — Admin
`200`: `[ { "id": 1, "name": "Pending", "code": "PENDING", "sort_order": 1 }, ... ]`.

**Implementation notes (Phase 7, verified 2026-12-01)**
- Paths: `GET /admin/orders/`, `GET /admin/orders/{id}/`, `PATCH /admin/orders/{id}/status/`, `PATCH /admin/orders/{id}/payment/`, `GET /admin/order-statuses/`. All enforce `IsAdminRole` (customer → `403`, anonymous → `401`); the two PATCH endpoints throttle under `admin_write` (120/min). No frontend admin UI existed **at the time of Phase 7**. **Updated later:** the admin books, genres, orders, inventory, and reports pages are implemented under `/admin/*`; see `README.md` §4 and §10.6.
- AO1 filters: `status` accepts a code (case-insensitive) or numeric id (unknown → empty list); `is_paid` accepts `true/1/false/0`; `search` is `icontains` over order number, customer name/email/phone; `date_from`/`date_to` are inclusive UTC dates on `created_at` (invalid ISO date → `400` field error); `expand=items` embeds line items. Newest first, `StandardPagination` (12/50), totals via the same annotations as O2.
- AO2 returns the O3 detail plus `paid_at` and `restocked_at` (admin-only audit fields).
- AO3 (`apps/orders/services.py::update_status`) locks the order row (`select_for_update`) inside `transaction.atomic()`, then enforces the D13 map: Pending→Shipped|Cancelled, Shipped→Delivered|Returned, Delivered→Returned, Returned→Refund; Cancelled/Refund terminal. Invalid move → `409 {"detail": "Invalid status transition.", "code": "invalid_status_transition", "fields": {"allowed": [...]}}` (sorted codes; `[]` for terminal states). The body accepts a status code or numeric id; unknown/missing → `400`. Repeating the same status is an invalid transition (`409`) — no self-moves exist in D13, so no separate idempotency mechanism was introduced.
- D11 restock (`services.restock_order`, reusable): on transition to Cancelled/Returned/Refund the service locks the order row, checks `restocked_at` (exactly-once guard), locks Stock rows by `book_id`, adds back each `OrderItem.quantity`, and stamps `restocked_at` — all in the same transaction as the status change, so failure rolls back both. Returned→Refund never restocks twice. If a Stock row is missing (DEL-10 permits this; only out-of-band deletion can cause it after a purchase), the service creates it inside the transaction and restores the purchased quantity — row creation is sanctioned by S3 ("creates the row if missing") and IM10, and skipping would permanently lose purchased stock contrary to D11. Read paths still treat absence as 0. Concurrent transitions serialize on the order lock (threaded tests: one `200`, one `409`, stock restored once).
- AO4 sets `is_paid` from an explicit boolean (DRF boolean coercion applies); false→true stamps `paid_at`, true→false clears it, repeated values are a no-op `200`. Runs under the order row lock. This is the approved manual payment marking (original `TogglePaymentStatus` parity) — still no gateway integration.
- Audit: status and payment changes emit structured `logger.info` records (`order_status_changed` / `order_payment_changed` with order id, admin id, from/to or value, timestamp). No audit table exists in DATABASE_DESIGN, so logging was used instead of a new model/migration.
- AO5 returns the six seeded statuses ordered by `sort_order, id`, unpaginated.

---

## 9. Inventory (admin)

### S1 `GET /admin/stock` — Admin
Params `search` (book title contains), `low_stock` (optional threshold), pagination.
```json
{ "count": 30, "results": [
  { "book_id": 1, "title": "Pride and Prejudice", "author": "Jane Austen",
    "quantity": 10, "updated_at": "2026-11-20T09:00:00Z" } ] }
```
Books without a stock row are returned with `quantity: 0` (parity with the left join).

### S2 `GET /admin/stock/{book_id}` — Admin
`200` single stock object; books with no row still return `{ "book_id": 1, "quantity": 0, "exists": false }` (or 404 — pick; recommend virtual zero).

### S3 `PUT /admin/stock/{book_id}` — Admin
`{ "quantity": 25 }` — absolute set, `0 ≤ quantity ≤ 1,000,000`; creates the row if missing (parity with `ManageStock`). `200` stock object. `404` unknown book. Use an increment endpoint (`POST .../adjust { "delta": -3 }`) only if the business needs movement history — not in original.

**Implementation notes (Phase 8, verified 2026-12-02).** Endpoints live at `/api/v1/admin/stock/`; anonymous requests get `401`, customers `403`. All three include active **and archived** books. Rows have the shape `{book_id, title, author, quantity, updated_at, exists}`; a missing stock row renders `quantity: 0`, `updated_at: null`, `exists: false`. S1 `search` is a title `icontains`, `low_stock` accepts `0–1,000,000` and filters strictly (`quantity < threshold`, missing rows count as 0), ordering is `title, id`, pagination is the standard 12/50. S2 returns the same row shape with virtual zero and `404` for unknown books. S3 sets a whole number (`25.5`, `"abc"`, negatives and `1,000,001` → `400` `fields.quantity`), creates the row when absent, returns `200`, and `404`s for unknown books; `POST|PATCH|DELETE` → `405`; no increment endpoint. Each S3 write is one transaction that locks the book row and then the stock row, so concurrent sets for the same missing row serialize while checkout/cart (stock lock last) and restock (order → stock) keep their lock order. IM10: `POST /admin/books/` now creates the zero-quantity Stock row in the same transaction as the book.

---

## 10. Reports (admin)

### R1 `GET /admin/reports/top-selling` — Admin

| Param | Default | Rules |
|---|---|---|
| `start_date` | today−7 | ISO date |
| `end_date` | today | ≥ start_date; maximum range 1 year |
| `limit` | 5 | 1–50 (original hardcodes top 5 via procedure) |

Query: group `OrderItem.quantity` where `order.is_paid = true` and `created_at` between dates; exclude orders in Cancelled/Returned/Refund (D10). Join books for title/author/cover.

`200`:
```json
{
  "start_date": "2026-11-19", "end_date": "2026-11-26",
  "results": [
    { "book_id": 5, "book_title": "Clean Code", "author": "Robert C. Martin",
      "cover_image": null, "units_sold": 14 }
  ]
}
```
`400` invalid/negative range. Empty result → `results: []` (the original shows "No records found").

> **R2 sales summary / dashboard KPIs are out of the MVP** (D10). The admin dashboard is a static landing page, as in the original. `R1` is the only report endpoint.

**Implementation notes (Phase 7, verified 2026-12-01)**
- Path: `GET /admin/reports/top-selling/`, `IsAdminRole` (customer `403`, anonymous `401`). Lives in `apps/reports` (services/serializers/views/urls); no models, no migrations.
- Query (`apps/reports/services.py::top_selling`): `OrderItem` filtered on `order__is_paid=True` and `order__created_at` in `[start_date 00:00, end_date+1day 00:00)` UTC, excluding orders whose status code is Cancelled/Returned/Refund; `values("book_id").annotate(units_sold=Sum("quantity")).order_by("-units_sold", "book_id")[:limit]` — one grouped query plus one book fetch for title/author/cover (current catalog values; archived books still appear). Ties break by `book_id` ascending.
- Defaults: `start_date` = today−7, `end_date` = today (UTC), `limit` = 5. Validation: `limit` 1–50, `end_date ≥ start_date`, range ≤ 366 days ("1 year"); violations → `400` with field errors. Empty result → `results: []`.
- Response matches the plan: `{start_date, end_date, results: [{book_id, book_title, author, cover_image, units_sold}]}`; `cover_image` is an absolute URL or `null`.

**Frontend notes (Phase 9, verified 2026-12-04)**
- The React page is `/admin/reports` (`frontend/src/pages/admin/ReportsPage.jsx`), inside the existing `AdminRoute`/`AdminLayout`; sidebar link "Reports". Service: `frontend/src/services/reportService.js::fetchTopSelling({startDate, endDate})` sends `start_date`/`end_date` only when non-empty and omits `limit` (server default 5 — no Top N selector).
- Initial load sends no date params; the date inputs and the displayed range are seeded from the response's `start_date`/`end_date` (the client never computes "last 7 days"). Reversed input dates are blocked client-side; server validation errors (e.g. the 366-day cap) are surfaced as field messages.
- Renders book title, optional cover thumbnail, author and units sold; loading, empty (`results: []`), populated and error-with-retry states implemented. The backend endpoint, serializers, services and tests were not modified in Phase 9.

---

## 11. Health / docs

- `GET /health` → `{ "status": "ok", "db": "ok" }` (no auth, no sensitive detail).
- `GET /api/schema` + `/api/docs` via drf-spectacular, restricted to non-production or admin.

---

## 12. Original feature → endpoint coverage

| Original action | New endpoint(s) |
|---|---|
| `Home/Index` (list, search, genre) | `GET /books`, `GET /genres` |
| `Cart/AddItem` (GET) | `POST /cart/items` |
| `Cart/RemoveItem` (GET) | `PATCH /cart/items/{book_id}` (decrement) or `DELETE` |
| `Cart/GetUserCart` | `GET /cart` |
| `Cart/GetTotalItemInCart` | `GET /cart` → `item_count` |
| `Cart/Checkout` | `POST /orders` |
| Order success/failure pages | Client routes driven by `201` / error codes |
| `UserOrder/UserOrders` | `GET /orders` |
| `AdminOperations/AllOrders` + modal | `GET /admin/orders`, `GET /admin/orders/{id}` |
| `TogglePaymentStatus` (GET) | `PATCH /admin/orders/{id}/payment` |
| `UpdateOrderStatus` | `GET /admin/order-statuses`, `PATCH /admin/orders/{id}/status` |
| `Book/Index/Add/Update/Delete` | `GET /books`, `POST/PUT/DELETE /admin/books` |
| `Genre/Index/Add/Update/Delete` | `GET /genres`, `POST/PUT/DELETE /admin/genres` |
| `Stock/Index`, `ManangeStock` | `GET /admin/stock`, `PUT /admin/stock/{book_id}` |
| `Reports/TopFiveSellingBooks` (public bug) | `GET /admin/reports/top-selling` (Admin only) |
| `Dashboard` (static) | Frontend-only static page (no KPIs — D10) |
