# DATABASE_DESIGN

**Status:** Implemented in Phase 2 (2026-11-30) — Django models and migrations match this design. This document remains the design reference. No schema changes were required by the later UI/API phases; one design detail was clarified in 2026-12-11: stock rows are created on admin book creation (IM10) and when restocking a missing row, while inventory reads still treat an absent row as zero (see DEL-10 below).
**Decisions:** D1–D16 finalized 2026-11-26 (see `MIGRATION_PLAN.md` §8). Money is INR with `DECIMAL(10,2)` (D1); no users/orders are imported (D8).
**Original DB:** SQL Server 2022 via EF Core 9 (`ApplicationDbContext : IdentityDbContext`), 5 migrations + 1 procedure migration.
**Target DB:** MySQL 8.x, InnoDB, `utf8mb4`, Django ORM.

---

## 1. Original schema (as migrated by EF Core)

Migration history (in order):

1. `20240403102550_init` — Identity tables, `Genre`, `OrderStatus`, `ShoppingCart`, `Book`, `Order`, `CartDetail`, `OrderDetail`.
2. `20240403111538_mig2` — adds `Order.Name`, `Email`, `MobileNumber`, `Address`, `PaymentMethod` (non-null, default `''`).
3. `20240403113215_mig3` — adds `Order.IsPaid` (default 0).
4. `20240426055110_mig-stock-mgt` — adds `Stock` with **unique** `BookId`.
5. `20250213151544_TopNSellingBooksStoredProcedure` — creates `dbo.Usp_GetTopNSellingBooksByDate`.

No `OnModelCreating` configuration exists; all relationships and constraints come from EF conventions + data annotations.

### 1.1 Cardinality

```
Genre 1 ──── * Book 1 ──── 1 Stock
                 │
                 ├──── * CartDetail * ──── 1 ShoppingCart        (ShoppingCart.UserId → AspNetUsers.Id, logical only)
                 └──── * OrderDetail * ──── 1 Order  * ──── 1 OrderStatus
                                                            Order.UserId → AspNetUsers.Id, logical only

AspNetUsers * ──── * AspNetRoles        (via AspNetUserRoles join table)
```

- All domain relationships are **one-to-many** or **one-to-one** (`Book`–`Stock`).
- The only true many-to-many is Identity's user↔role.
- There is **no FK** from `ShoppingCart.UserId` or `Order.UserId` to `AspNetUsers`.
- `Genre`→`Book`, `Book`→`CartDetail`, `Book`→`OrderDetail`, `Book`→`Stock`, `ShoppingCart`→`CartDetail`, `Order`→`OrderDetail`, `OrderStatus`→`Order` are all **ON DELETE CASCADE**.

### 1.2 Access-path indexes created by EF

| Index | Table | Columns | Unique |
|---|---|---|---|
| PK | all tables | `Id` (identity) | yes |
| `UserNameIndex` | AspNetUsers | `NormalizedUserName` (filtered) | yes |
| `EmailIndex` | AspNetUsers | `NormalizedEmail` | no |
| `RoleNameIndex` | AspNetRoles | `NormalizedName` (filtered) | yes |
| `IX_Book_GenreId` | Book | `GenreId` | no |
| `IX_CartDetail_BookId` / `IX_CartDetail_ShoppingCartId` | CartDetail | FKs | no |
| `IX_Order_OrderStatusId` | Order | `OrderStatusId` | no |
| `IX_OrderDetail_BookId` / `IX_OrderDetail_OrderId` | OrderDetail | FKs | no |
| `IX_Stock_BookId` | Stock | `BookId` | **yes** |
| Identity join/FK indexes | AspNet* | as per Identity | — |

Missing indexes relevant to queries: `Book.BookName` (search), `Order.UserId` (my-orders), `Order.CreateDate` (reports), `CartDetail(ShoppingCartId, BookId)` uniqueness.

---

## 2. Target Django model design

### 2.1 Naming and type conventions

| Original | Django / MySQL | Notes |
|---|---|---|
| `int` identity PK | `BigAutoField` → `BIGINT AUTO_INCREMENT` | Django default |
| `string` GUID (Identity) | `BigAutoField` | No GUID values are imported (D8); §6 is reference only |
| `nvarchar(n)` | `VARCHAR(n)` | MySQL length is characters; widen limits where noted |
| `nvarchar(max)` | `VARCHAR(255)` for filenames, `TEXT` for free text | Never store unbounded arbitrary strings where a limit is known |
| `float`/`double` | `DECIMAL(10,2)` | Money precision; never float; values are **INR** (D1) |
| `bit` | `BOOLEAN` / `TINYINT(1)` | |
| `datetime2` (UTC) | `DATETIME(6)` | Store UTC, `USE_TZ=True` |
| table `PascalCase` | `snake_case` app tables | e.g. `books_book`, `orders_order` |
| `UserId` string | `user_id BIGINT` FK | Real FK in target |

MySQL settings: `ENGINE=InnoDB`, `CHARSET=utf8mb4`, default collation `utf8mb4_0900_ai_ci` (case-insensitive, preserves original search behaviour; `utf8mb4_0900_as_cs` would require explicit `Lower()` comparisons).

### 2.2 `accounts_user` (replaces `AspNetUsers`)

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK | `AspNetUsers.Id` (remapped) |
| `email` | VARCHAR(254) | **unique**, required, `USERNAME_FIELD` (stored lower-case) | `Email`/`UserName` |
| `full_name` | VARCHAR(150) | blank | new (optional; not in original) |
| `phone_number` | VARCHAR(20) | blank | source for order mobile default (optional) |
| `role` | VARCHAR(10) | choices `ADMIN`/`CUSTOMER`, default `CUSTOMER`, indexed | `AspNetUserRoles` + `AspNetRoles` collapsed |
| `is_active` | BOOLEAN | default true | `Lockout`/active |
| `is_staff` / `is_superuser` | BOOLEAN | default false | Django admin access |
| `password` | VARCHAR(128) | required | `PasswordHash` (algorithm changes, see §6.3) |
| `date_joined` | DATETIME(6) | auto | new |
| `last_login` | DATETIME(6) | null | Identity equivalent |

Django-created tables retained: `django_migrations`, `django_content_type`, `auth_permission`, `auth_group`, `auth_group_permissions`, `django_admin_log`, plus simplejwt `token_blacklist_*` (and session table only if the Django admin uses sessions).

**Dropped Identity-only tables:** `AspNetRoles`, `AspNetUserRoles`, `AspNetRoleClaims`, `AspNetUserClaims`, `AspNetUserLogins`, `AspNetUserTokens`. Roles collapse into the `role` column; Django `auth_group` is used only if the admin needs it. Claims, external logins, and authenticator tables are **not** reproduced (D7).

**Identity behaviour (finalized):**
- Custom `AbstractBaseUser` + `PermissionsMixin`; **no `username`** column (`USERNAME_FIELD = "email"`).
- No email confirmation, no SMTP, no password-reset tables/tokens (D3). Registration creates an immediately usable account; `is_active` defaults to `true`.
- No lockout counters stored in the app DB; brute-force protection is DRF throttling (per-IP and per-email) rather than persisted lockout state.
- Tokens come from SimpleJWT stateless access/refresh + `token_blacklist_*` (D6); no session/2FA tables (D7).

### 2.3 `genres_genre`

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK | `Genre.Id` |
| `name` | VARCHAR(40) | required, **unique** (recommended), indexed | `GenreName` |

Delta: original allows duplicate names (only seeded 6). Unique name prevents ambiguous filtering. Genres are **not** archived: deletion is blocked (`PROTECT` / `409`) while any book references them (D5).

### 2.4 `books_book`

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK | `Book.Id` |
| `title` | VARCHAR(40) → recommend VARCHAR(200) | required | `BookName` (40) |
| `author` | VARCHAR(40) → recommend VARCHAR(150) | required | `AuthorName` (40) |
| `price` | DECIMAL(10,2) | required, `>= 0` check, max 99,999,999.99; **INR** (D1) | `Price` (double) |
| `cover_image` | VARCHAR(100) / ImageField | blank | `Image` (filename) |
| `genre` | FK → `genres_genre` | `on_delete=PROTECT` (**recommended**; original CASCADE), indexed | `GenreId` |
| `is_active` | BOOLEAN | default true; archived books are hidden from the public catalog (D5) | new |
| `created_at` / `updated_at` | DATETIME(6) | auto | new (recommended) |

Indexes: `genre_id` (FK), `(genre_id, title)`. Search is `icontains` on title+author with the `utf8mb4_0900_ai_ci` collation (D14), which cannot use a B-tree prefix index; add a MySQL `FULLTEXT(title, author)` index only if catalog search performance requires it. Do not index `price`.

Constraint note: the original has no uniqueness on title (duplicate titles are seeded across genres). Recommend **no** global unique constraint; optionally unique `(title, author, genre)`.

### 2.5 `inventory_stock` (replaces `Stock`)

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK | `Stock.Id` |
| `book` | OneToOne → `books_book` | **unique**, `PROTECT` (original CASCADE; delete strategy decision D5), required | `BookId` |
| `quantity` | INTEGER | required, `>= 0` check, default 0 | `Quantity` |
| `updated_at` | DATETIME(6) | auto | new |

Original used `IDENTITY` PK + separate unique book FK; a OneToOne with a unique FK is equivalent. Keep the explicit unique index name for clarity (`inventory_stock_book_id_key`).

### 2.6 `cart_cart` (replaces `ShoppingCart`)

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK | `ShoppingCart.Id` |
| `user` | OneToOne → `accounts_user` | `CASCADE`, **unique**, required | `UserId` (was free string) |
| `created_at` / `updated_at` | DATETIME(6) | auto | new |

`IsDeleted` is dropped — it is never read or written in the original. Cart rows are hard-deleted on checkout/removal; catalog deletion uses `books_book.is_active` archiving (D5).

### 2.7 `cart_cartitem` (replaces `CartDetail`)

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK | `CartDetail.Id` |
| `cart` | FK → `cart_cart` | `CASCADE`, required, indexed | `ShoppingCartId` |
| `book` | FK → `books_book` | `CASCADE` (cart lines may die with a book), required | `BookId` |
| `quantity` | INTEGER | required, check `1 <= quantity <= 99` (D12) | `Quantity` |
| `unit_price` | DECIMAL(10,2) | required, `>= 0` | `UnitPrice` |
| `created_at` / `updated_at` | DATETIME(6) | auto | new |

**Unique constraint `(cart, book)`** — the original enforces one line per book only in application code. This is required for `update_or_create` / race safety.

### 2.8 `orders_orderstatus` (replaces `OrderStatus`)

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK (seed rows inserted with explicit IDs 1–6) | `OrderStatus.Id` |
| `name` | VARCHAR(20) | required, **unique** | `StatusName` |
| `code` | VARCHAR(20) | required, unique, e.g. `PENDING` | new (stable API key) |
| `sort_order` | SMALLINT | default 0 | new |

`StatusId` is **not** reproduced (it duplicated `Id` and was unused). Seed rows: Pending, Shipped, Delivered, Cancelled, Returned, Refund.

### 2.9 `orders_order` (replaces `Order`)

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK | `Order.Id` |
| `order_number` | VARCHAR(20) | unique (recommended, e.g. `ORD-20261126-000123`) | new |
| `user` | FK → `accounts_user` | `PROTECT`, required, indexed | `UserId` (was free string) |
| `status` | FK → `orders_orderstatus` | `PROTECT`, required, indexed | `OrderStatusId` |
| `created_at` | DATETIME(6) | auto, indexed with `user` | `CreateDate` (UTC) |
| `customer_name` | VARCHAR(30) → recommend 100 | required | `Name` |
| `customer_email` | VARCHAR(30) → recommend 254 | required, validated email | `Email` |
| `customer_phone` | VARCHAR(20) | required | `MobileNumber` (unbounded originally) |
| `shipping_address` | VARCHAR(200) → recommend 500 | required | `Address` |
| `payment_method` | VARCHAR(10) | choices `COD`/`ONLINE`, required | `PaymentMethod` (enum in C#) |
| `is_paid` | BOOLEAN | default false | `IsPaid` |
| `paid_at` | DATETIME(6) | null (recommended) | new |
| `restocked_at` | DATETIME(6) | null; set once when stock is restored (D11) | new |
| `total_amount` | DECIMAL(10,2) | **not stored** — derive `SUM(orderitem.unit_price * quantity)`; if denormalized it must still be `DECIMAL(10,2)` INR (D1) | derived from `OrderDetail` |

`IsDeleted` is dropped (never used). If soft delete is wanted, use `cancelled` status instead of a deleted flag.

Indexes: `user_id`, `status_id`, `created_at`, composite `(user_id, created_at DESC)` for order history, `(is_paid, created_at)` for reports.

### 2.10 `orders_orderitem` (replaces `OrderDetail`)

| Field | Type | Constraints | Source |
|---|---|---|---|
| `id` | BIGINT | PK | `OrderDetail.Id` |
| `order` | FK → `orders_order` | `CASCADE`, required, indexed | `OrderId` |
| `book` | FK → `books_book` | `PROTECT` (**recommended**; original CASCADE) | `BookId` |
| `book_title` | VARCHAR(200) | required snapshot | new (historical integrity) |
| `book_author` | VARCHAR(150) | required snapshot | new |
| `quantity` | INTEGER | required, `>= 1` | `Quantity` |
| `unit_price` | DECIMAL(10,2) | required, `>= 0` | `UnitPrice` |

Unique constraint: none (a book may appear once per order in practice; `(order, book)` unique is safe and recommended). Index `order_id`, `book_id`.

Why snapshots: the original reads `Book.BookName`/`Book.Price` live, so renaming a book or changing its price rewrites history. Snapshots plus `PROTECT` make order history immutable.

---

## 3. Relationship summary (target)

| Relation | Type | On delete | Null |
|---|---|---|---|
| Genre → Book | 1:N | PROTECT (was CASCADE) | no |
| Book → Stock | 1:1 (unique FK) | PROTECT (D5) | no (row may be absent → treat as 0) |
| User → Cart | 1:1 (unique) | CASCADE | no |
| Cart → CartItem | 1:N | CASCADE | no |
| Book → CartItem | 1:N | CASCADE | no |
| User → Order | 1:N | PROTECT | no |
| OrderStatus → Order | 1:N | PROTECT | no |
| Order → OrderItem | 1:N | CASCADE | no |
| Book → OrderItem | 1:N | PROTECT | no |
| CartItem (cart, book) | unique pair | — | — |

No many-to-many domain relationships exist in either schema (except Identity roles, replaced by a role column).

---

## 4. Original → target mapping table (column level)

> Under D8 no rows for users, carts, orders, or images are migrated. Rows describing those entities are retained only to explain the structural mapping.

| Original column | Target field | Transformation |
|---|---|---|
| `Genre.Id` | `Genre.id` | direct |
| `Genre.GenreName` | `Genre.name` | direct; dedupe before unique constraint |
| `Book.Id` | `Book.id` | direct |
| `Book.BookName` | `Book.title` | direct |
| `Book.AuthorName` | `Book.author` | direct |
| `Book.Price` (float) | `Book.price` DECIMAL(10,2) | `ROUND(price, 2)`; flag values with >2 decimals |
| `Book.Image` (filename or null) | `Book.cover_image` | copy file from `wwwroot/images` to `MEDIA_ROOT/books/`; null → blank |
| `Book.GenreId` | `Book.genre_id` | direct |
| `Stock.BookId` | `Stock.book_id` | direct (unique kept) |
| `Stock.Quantity` | `Stock.quantity` | direct; clamp negatives to 0 |
| `ShoppingCart.UserId` (GUID) | `Cart.user_id` | resolve via user map; drop cart if user missing |
| `ShoppingCart.IsDeleted` | — | dropped |
| `CartDetail.ShoppingCartId` | `CartItem.cart_id` | direct |
| `CartDetail.BookId` | `CartItem.book_id` | direct |
| `CartDetail.Quantity` | `CartItem.quantity` | direct; drop lines with qty < 1 or > 999 (report) |
| `CartDetail.UnitPrice` | `CartItem.unit_price` | rounded to 2 dp; snapshot at add, never recomputed (D15) |
| `Order.UserId` (GUID) | `Order.user_id` | reference only — no orders are migrated under D8 |
| `Order.CreateDate` | `Order.created_at` | treat as UTC (`DateTime2` was assigned `UtcNow`); set USE_TZ |
| `Order.OrderStatusId` | `Order.status_id` | map by name, not id |
| `Order.IsDeleted` | — | dropped; orders with `1` (none expected) should be reviewed |
| `Order.Name/Email/MobileNumber/Address` | `customer_name/customer_email/customer_phone/shipping_address` | direct, truncate/flag over-limit values |
| `Order.PaymentMethod` | `payment_method` | normalise to `COD`/`ONLINE` |
| `Order.IsPaid` | `is_paid` | 1 → true; set `paid_at` unknown → null |
| `OrderStatus.StatusId` | — | dropped |
| `OrderStatus.StatusName` | `OrderStatus.name` + `code` | name direct, code = upper snake |
| `OrderDetail.*` | `OrderItem.*` | snapshots filled from current books at migration time; note that pre-migration renames/prices cannot be recovered |
| `AspNetUsers.Id` | `User.id` | **remapped** (map table) |
| `AspNetUsers.Email/UserName` | `User.email` | lower-case; dedupe conflicts |
| `AspNetUsers.PasswordHash` | `User.password` | incompatible format — see §6.3 |
| `AspNetUsers.EmailConfirmed` | — | not reproduced; all seeded/registered accounts are active immediately (D3) |
| `AspNetUserRoles` + `AspNetRoles.Name` | `User.role` | `Admin` → `ADMIN`, `User` → `CUSTOMER`; users without a role → `CUSTOMER` |

---

## 5. Seed data (target fixtures, no credentials)

| Entity | Rows |
|---|---|
| Roles | `ADMIN`, `CUSTOMER` (as a `role` value) |
| OrderStatus | 6: Pending, Shipped, Delivered, Cancelled, Returned, Refund (fixed IDs 1–6, stable `code`) |
| Genre | 6: Romance, Action, Thriller, Crime, SelfHelp, Programming |
| Book | 30 (5 per genre; duplicate titles exist across genres — review before enforcing any title constraint) |
| Stock | 10 units per seeded book |
| Users | **none seeded with a known password.** First admin created via the `create_admin` management command with a runtime-prompted password; no env-var or default password (D2) |

Seed implementation: statuses via a data migration (explicit IDs 1–6); genres/books/stock via an idempotent `seed_catalog` management command using stable seed IDs and `get_or_create` (never `update_or_create` over admin edits). The command is an explicit provisioning step, never executed automatically in production. Running it twice must not change row counts or contents.

---

## 6. Data migration (SQL Server → MySQL) — **closed by D8 (not applicable)**

> **D8 confirmed 2026-11-26:** there is no live data. The target is a fresh MySQL database with an idempotent seed of genres, catalog, stock, and order statuses. Users, passwords, carts, and orders are not migrated. This section is retained as a reference only and is **not** part of the implementation plan.

### 6.1 Is there data to migrate?

No — confirmed by the project owner. The implementation starts from an empty MySQL schema plus the seed defined in §5.

### 6.2 ETL order and keys (reference only)

1. Genres → capture old→new id map (ids are small; direct mapping usually works, but do not rely on it).
2. Books → map genre via old id; copy image files; verify every old filename exists on disk (missing → blank cover + report).
3. Stock → map books; ensure one row per book.
4. Users → export `AspNetUsers` + `AspNetUserRoles`; create `User` rows; write `user_map.csv` (old GUID → new id). Never copy password hashes blindly (§6.3).
5. Carts/CartItems → map users/books; drop carts for deleted users; dedupe `(cart, book)` lines by summing quantity (original could not create duplicates, but verify).
6. Orders/OrderItems → map users, statuses by name, books; populate title/author snapshots from the current `Book` row; keep timestamps UTC.
7. Recompute sequences (`ALTER TABLE ... AUTO_INCREMENT`), validate counts and sums.
8. Run reconciliation queries (below).

### 6.3 Password hashes

Not applicable (D9): no users are migrated. Retained for reference only — if legacy users ever need importing later, the recommended path is a forced password reset rather than carrying over ASP.NET Core Identity hashes.

### 6.4 Reconciliation checks (reference only)

- `COUNT(Book)` vs source; `SUM(stock.quantity)` vs source.
- Every `OrderItem.book_id` exists; every `Order.status_id` maps to a name present in the source.
- `SUM(item.quantity * item.unit_price)` per order vs source-computed total (accept rounding deltas ≤ 0.01 per line).
- No orphan `CartItem`/`OrderItem`; no duplicate `(cart, book)` or `(order, book)` after dedupe.
- All cover filenames resolve to an existing file or are blank.

### 6.5 Report query replacement

Original stored procedure logic → ORM/report query over `OrderItem` joined to `Order`:

```
filter: order.is_paid = true AND order.created_at between start and end
group by book
aggregate: SUM(quantity) AS units_sold
order by units_sold DESC
limit N (default 5)
```

Decision D10: whether cancelled/returned/refunded paid orders should be excluded (recommended: exclude `CANCELLED`, `RETURNED`, `REFUND`; the original does not).

---

## 7. Index plan (target)

| Table | Index | Purpose |
|---|---|---|
| `books_book` | `genre_id` | genre filter |
| `books_book` | `title` (prefix index acceptable) | search |
| `inventory_stock` | unique `book_id` | 1:1 + fast lookup |
| `cart_cart` | unique `user_id` | one cart per user |
| `cart_cartitem` | unique `(cart_id, book_id)` | one line per book |
| `orders_order` | `(user_id, created_at)` | order history |
| `orders_order` | `(is_paid, created_at)` | reports |
| `orders_order` | `status_id` | admin filter |
| `orders_orderitem` | `order_id` | order detail + totals |
| `orders_orderitem` | `book_id` | report join |
| `orders_orderitem` | unique `(order_id, book_id)` (recommended) | integrity |
| `accounts_user` | unique `email`, `role` | login, admin lists |
| `genres_genre` | unique `name` | duplicate prevention |

---

## 8. Design deltas summary (original → target)

| # | Delta | Reason | Action needed |
|---|---|---|---|
| DEL-1 | `FLOAT` → `DECIMAL(10,2)` | Money correctness | **Confirmed:** INR, 2 dp (D1) |
| DEL-2 | Real FKs for `user` on cart/order | Referential integrity | New FKs; no legacy mapping needed (D8) |
| DEL-3 | Book/Genre delete `CASCADE` → `PROTECT` + `is_active` archive | Protect order history | **Confirmed** (D5); admin archive UX |
| DEL-4 | Order item title/author snapshots | Immutable history | Written at checkout; no backfill (D8, D15) |
| DEL-5 | Drop `IsDeleted`, `StatusId` | Dead schema | None |
| DEL-6 | Unique genre name, unique cart line | Data integrity | Dedupe seed/legacy |
| DEL-7 | Add timestamps, `order_number`, `paid_at` | Audit/UX | **Confirmed** |
| DEL-8 | Widen name/email/address limits | Original limits (30-char email) are unusable | Reflected in `API_PLAN.md` B3/O1 |
| DEL-9 | Status codes (`PENDING`…) | Stable API contract | None |
| DEL-10 | Stock row optional per book | Original allows missing stock | Treat absent as 0 on inventory reads (S1/S2/S3). Rows are created on admin book creation (IM10) and recreated when restocking a missing row; automatic creation is otherwise not performed. *(Clarified 2026-12-11 to match IM10/restock implementation; the original design text said "no auto-create".)* |
