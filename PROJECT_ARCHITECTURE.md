# PROJECT_ARCHITECTURE

**Project:** Online Book Store — ASP.NET Core MVC → Python/Django + React rebuild
**Status at time of writing (2026-11-26):** Analysis and planning only. No new application code had been written. No original C# files were modified.
**Implementation status (2026-12-11):** The rebuild described in §9 is implemented: backend APIs, customer storefront, cart/checkout/orders, admin UIs, inventory, and reports. Delivery records are maintained in `DEVELOPMENT_PROGRESS.md`; §9 remains the architecture reference and §10 records the original planning boundary.
**Decisions:** D1–D16 finalized 2026-11-26 (`MIGRATION_PLAN.md` §8).
**Analysis date:** 2026-11-26
**Source analysed:** `D:\Git Repos\Dhiraj\OnlineBookStore` (git branch `master`, commit `8b3c96e`)

---

## 1. Original System Overview

| Item | Verified value |
|---|---|
| Framework | ASP.NET Core MVC, target `net9.0` (`BookShoppingCartMvcUI/BookShoppingCartMvcUI.csproj`) |
| Language | C# (nullable + implicit usings enabled) |
| ORM | EF Core 9.0.1, SQL Server provider |
| Database | SQL Server 2022 (developer-machine instance) |
| Authentication | ASP.NET Core Identity (cookie auth) with `IdentityUser` / `IdentityRole` |
| UI | Razor views + Bootstrap 5 (one page of inline JS) |
| Entry point | `BookShoppingCartMvcUI/Program.cs` |
| Deployment | Original repository's deployment files (web on port 8080, SQL Server on 1433) |
| Seeding | `Data/DbSeeder.cs`, executed on every startup |
| Reports | Stored procedure `Usp_GetTopNSellingBooksByDate` created by a migration |

There is exactly one web project (`BookShoppingCartMvcUI`). There are no separate domain/application/infrastructure projects; layers are folders inside the web project.

### 1.1 Startup pipeline (`Program.cs`)

1. Registers `ApplicationDbContext` with SQL Server using connection string **`DefaultConnection`**.
   - Note: `appsettings.json` defines a connection string named **`conn`**, while `appsettings.Development.json` defines **`DefaultConnection`**. The app therefore only starts with the Development settings (or in the original deployment environment where the variable is missing). This is an existing configuration defect; the rebuild must use environment-driven configuration.
2. Registers Identity with `RequireConfirmedAccount = true`, EF stores, default UI, default token providers.
3. Registers repositories and services as transient: `IHomeRepository`, `ICartRepository`, `IUserOrderRepository`, `IStockRepository`, `IGenreRepository`, `IFileService`, `IBookRepository`, `IReportRepository`.
4. Calls `DbSeeder.SeedDefaultData(...)` on every startup (applies pending migrations, seeds roles/user/catalog/stock/statuses).
5. Pipeline: developer exception page (dev) / exception handler + HSTS (prod), HTTPS redirection, static files, routing, authorization, default MVC route `{controller=Home}/{action=Index}/{id?}`, Razor Pages (Identity UI). Authentication/authorization middleware is added implicitly by minimal hosting once Identity is registered; there is no explicit `UseAuthentication()` call.
6. `UseHttpsRedirection()` and static-file serving; no CORS policy (irrelevant for server-rendered MVC, required after the SPA split).

### 1.2 Original layering

```
Controllers  →  Repositories (data access + business logic)  →  EF Core DbContext  →  SQL Server
     ↓                    ↓
  Razor Views        DTOs / ViewModels
     ↓
wwwroot/images (uploaded book covers), wwwroot/css/bootstrap.min.css
```

Business logic lives almost entirely inside repositories and controllers; models are anemic. There is no service layer, no validation layer beyond data annotations, no unit/integration tests, and no logging beyond `ILogger` injection in `HomeController` and `Console.WriteLine` in the seeder.

---

## 2. Controllers (verified inventory)

| Controller | Authorization | Actions | Notes |
|---|---|---|---|
| `HomeController` | anonymous | `Index(sterm, genreId)`, `Privacy`, `Error` | Public catalog: search + genre filter |
| `CartController` | `[Authorize]` (any signed-in user) | `AddItem(bookId, qty=1, redirect=0)` GET, `RemoveItem(bookId)` GET, `GetUserCart`, `GetTotalItemInCart`, `Checkout` GET/POST, `OrderSuccess`, `OrderFailure` | Mutations happen on **GET** requests |
| `UserOrderController` | `[Authorize]` | `UserOrders` | Current user's order history |
| `AdminOperationsController` | `[Authorize(Roles=Admin)]` | `AllOrders`, `TogglePaymentStatus(orderId)` GET, `UpdateOrderStatus(orderId)` GET/POST, `Dashboard` | Payment toggle is a **GET** |
| `BookController` | `[Authorize(Roles=Admin)]` | `Index`, `AddBook` GET/POST, `UpdateBook(id)` GET/POST, `DeleteBook(id)` GET | Delete is a **GET** |
| `GenreController` | `[Authorize(Roles=Admin)]` | `Index`, `AddGenre` GET/POST, `UpdateGenre(id)` GET/POST, `DeleteGenre(id)` GET | Delete is a **GET** |
| `StockController` | `[Authorize(Roles=Admin)]` | `Index(sTerm)`, `ManangeStock(bookId)` GET/POST | Action name is misspelled in the original |
| `ReportsController` | **none** | `TopFiveSellingBooks(sDate, eDate)` | See security finding S1: the repository-level `[Authorize]` attribute is not enforced |

Identity UI (`Areas/Identity/Pages/Account/...`) is standard ASP.NET Core scaffolded Identity: Register (assigns the `User` role, line 125 of `Register.cshtml.cs`), Login, Logout, Forgot/Reset password, Confirm email, 2FA, external login, and account management (change password, personal data download/delete, email change).

---

## 3. Domain models (`Models/`)

| Entity | Table | Key fields | Relationships |
|---|---|---|---|
| `Genre` | `Genre` | `Id` (int identity), `GenreName` (required, 40) | 1 → many `Book` |
| `Book` | `Book` | `Id`, `BookName` (required, 40), `AuthorName` (required, 40), `Price` (double), `Image` (nullable), `GenreId` (required) | FK → `Genre` (cascade); 1 → many `OrderDetail`; 1 → many `CartDetail`; 1 → 0..1 `Stock` |
| `Stock` | `Stock` | `Id`, `BookId`, `Quantity` | FK → `Book` (cascade), **unique** `BookId` |
| `ShoppingCart` | `ShoppingCart` | `Id`, `UserId` (string, **no FK**), `IsDeleted` (default false, never used) | 1 → many `CartDetail` |
| `CartDetail` | `CartDetail` | `Id`, `ShoppingCartId`, `BookId`, `Quantity`, `UnitPrice` | FKs → `ShoppingCart`, `Book` (both cascade) |
| `Order` | `Order` | `Id`, `UserId` (**no FK**), `CreateDate` (UTC), `OrderStatusId`, `IsDeleted` (unused), `Name` (30), `Email` (30), `MobileNumber`, `Address` (200), `PaymentMethod` (30), `IsPaid` (default false) | FK → `OrderStatus` (cascade); 1 → many `OrderDetail` |
| `OrderDetail` | `OrderDetail` | `Id`, `OrderId`, `BookId`, `Quantity`, `UnitPrice` | FKs → `Order`, `Book` (both cascade) |
| `OrderStatus` | `OrderStatus` | `Id`, `StatusId` (redundant duplicate of `Id`), `StatusName` (20) | 1 → many `Order` |
| `IdentityUser` | `AspNetUsers` | `Id` (GUID string), email/user name, password hash, lockout, 2FA flags | Identity join tables |

`OrderStatus` carries **both** `Id` and `StatusId`; the seeder writes `StatusId` values 1–6 while `Id` is generated by the identity column, and only `Id` is ever used as the FK. The duplicate column should not be reproduced.

### 3.1 DTOs / View models (`Models/DTOs/`)

| DTO | Purpose |
|---|---|
| `BookDTO` | Create/update book form; adds `IFormFile ImageFile` and `IEnumerable<SelectListItem> GenreList` |
| `BookDisplayModel` | Home page: books + genres + search term + selected genre |
| `CheckoutModel` | Name, Email (max 30), MobileNumber, Address (max 200), PaymentMethod |
| `GenreDTO` | Genre create/update |
| `OrderDetailModalDTO` | Wraps order lines for the Bootstrap modal |
| `StockDTO` | `BookId` + `Quantity` (`[Range(0, int.MaxValue)]`) |
| `StockDisplayModel` | Read model for stock list (book + quantity) |
| `TopNSoldBookModel` / `TopNSoldBooksVm` | Report row (book, author, units sold) and report envelope (date range) |
| `UpdateOrderStatusModel` | `OrderId`, `OrderStatusId`, status dropdown |

Constants: `Roles` enum (`User=1`, `Admin`), `PaymentMethods` enum (`COD=1`, `Online`).

---

## 4. Repositories and business logic

| Repository | Key logic |
|---|---|
| `HomeRepository.GetBooks(sTerm, genreId)` | Query with `AsNoTracking`, includes `Genre`/`Stock`, **prefix** search on title (`StartsWith`), genre equality filter, projects `GenreName` and `Quantity` (0 when no stock row). Recent refactor replaced the original in-memory filtering. |
| `CartRepository.AddItem(bookId, qty)` | Opens a transaction, finds/creates the user's cart, increments an existing line or inserts a new line with the book's current price, commits, returns cart line count. **All exceptions are swallowed** and the count is still returned. No stock check. |
| `CartRepository.RemoveItem(bookId)` | Decrements quantity; deletes the line when quantity is 1. Exceptions swallowed. |
| `CartRepository.GetUserCart` | Cart + details + book + stock + genre for the current user. |
| `CartRepository.GetCartItemCount` | Counts cart **lines** (not units). |
| `CartRepository.DoCheckout(model)` | In a transaction: require signed-in user, non-empty cart, `Pending` status; create `Order` (UTC now, `IsPaid=false`, Pending); copy each line into `OrderDetail` with the cart's `UnitPrice`; validate `quantity <= stock.Quantity`; decrement stock; remove cart lines; commit. Returns `false` on any exception (message discarded). |
| `BookRepository` | CRUD; `GetBooks` includes `Genre`. `Update` uses `DbContext.Update` on a detached entity. |
| `GenreRepository` | CRUD; plain `ToList`. |
| `StockRepository.ManageStock` | Creates the stock row if missing, otherwise **sets an absolute quantity** (not an increment). `GetStocks` left-joins books to stock and filters by title `Contains` (case-insensitive via SQL Server collation). |
| `UserOrderRepository` | `UserOrders(getAll)`: all orders with status + details + book + genre; filtered to current user unless admin. `ChangeOrderStatus` sets the status unconditionally. `TogglePaymentStatus` flips `IsPaid`. |
| `ReportRepository.GetTopNSellingBooksByDate` | Raw SQL call to `Usp_GetTopNSellingBooksByDate`. The `[Authorize(Roles=Admin)]` attribute sits on the repository class and has **no effect** (plain class, not a controller/filter). |

### 4.1 Stored procedure `Usp_GetTopNSellingBooksByDate` (created in migration `20250213151544_TopNSellingBooksStoredProcedure.cs`)

- CTE `UnitSold` groups `OrderDetail.Quantity` by `BookId` for orders where `IsPaid = 1 AND IsDeleted = 0 AND CreateDate BETWEEN @startDate AND @endDate`.
- Returns `TOP 5` books (name, author, image) ordered by units sold descending.
- The report defaults to the **last 7 days** when no dates are supplied (`ReportsController`).

### 4.2 File upload service (`Shared/FileService.cs`)

- Saves to `wwwroot/images` with a `Guid`-based filename, creating the folder if needed.
- Extension whitelist `[".jpeg", ".jpg", ".png"]` (case-sensitive comparison) and a **1 MB** limit enforced in the controller, not the service.
- `DeleteFile` throws `FileNotFoundException` when the file is absent.
- Filename is stored in `Book.Image`; views render `/images/{Image}` or fall back to `/images/NoImage.png`.

### 4.3 Database seeding (`Data/DbSeeder.cs`)

- Applies pending migrations; creates `Admin` and `User` roles.
- Creates an admin account. **The email and password are hardcoded in source and in the README — they are intentionally not reproduced here and must not be carried into the new system.**
- Seeds 6 genres, 30 books (5 per genre, duplicated titles across genres), one `Stock` row of 10 units per seeded book via raw SQL, and 6 order statuses (`Pending, Shipped, Delivered, Cancelled, Returned, Refund`).
- Seeding runs on every boot; catalog/status writes are guarded by emptiness checks, and the stock insert is guarded by `NOT EXISTS`.

---

## 5. Views / frontend functionality

| Area | Layout | Behaviour |
|---|---|---|
| `Home/Index` | `_Layout` | Genre dropdown + title search + Reset. Book cards with cover or `NoImage.png`, genre, author, price. "Add to cart" button only when `Quantity > 0`, otherwise "Out of stock". Inline JS `add(bookId)` redirects anonymous users to the Identity login page, otherwise calls `GET /Cart/AddItem?bookId=` and updates the badge. |
| `Cart/GetUserCart` | `_Layout` | Table: book, image, genre, `price × qty`, line total, +/- controls. "+" is hidden when line quantity equals stock; "-" always shown. Cart total, Checkout link, empty state. |
| `Cart/Checkout` | `_Layout` | Name, Email, Mobile, Address, Payment method dropdown (COD/Online). No payment gateway. |
| `Cart/OrderSuccess`, `OrderFailure` | `_Layout` | Static confirmation/failure pages. |
| `UserOrder/UserOrders` | `_Layout` | Per-order date, status, nested item table and total. **Totals use the current `Book.Price`, not the stored `UnitPrice`.** |
| `AdminOperations/Dashboard` | `_AdminLayout` | Static "Welcome" page — no metrics. |
| `AdminOperations/AllOrders` | `_AdminLayout` | All orders table (date, name, email, mobile, address, payment method/paid flag, status), Bootstrap modal with order lines, links to change status and toggle payment. No pagination, search or filters. Original UI defect: the Email and Mobile **column headers are swapped** relative to the cell order. |
| `AdminOperations/UpdateOrderStatus` | `_AdminLayout` | Status dropdown (all 6 statuses), submit. |
| `Book/Index`, `AddBook`, `UpdateBook` | `_AdminLayout` | CRUD tables and forms; delete uses a JS `confirm()` and a GET link; update shows the existing cover. |
| `Genre/Index`, `AddGenre`, `UpdateGenre` | `_AdminLayout` | CRUD table and forms; delete via GET with `confirm()`. |
| `Stock/Index`, `ManangeStock` | `_AdminLayout` | Search + stock table; edit form with absolute quantity. |
| `Reports/TopFiveSellingBooks` | `_Layout` (public) | Date range filter (defaults to last 7 days), results table. Not admin-protected. |
| `Shared/_Layout` | — | Public nav: Home, Privacy, admin Dashboard link, cart badge, Register/Login or greeting + Logout. Cart count loaded via `GET /Cart/GetTotalItemInCart` on every page. |
| `Shared/_AdminLayout` | — | Sidebar: Home, Orders, Stock, Genre, Books, Top Selling Items; "Welcome {user}", manage account, logout. |
| `Shared/_Notifications` | — | Bootstrap alerts driven by `TempData["successMessage"]` / `TempData["errorMessage"]`. |

There are 3 files under `wwwroot/images`: a placeholder `NoImage.png`, one uploaded GUID `.jpg`, and an unused `hobbit.jfif`. No client-side framework, bundler or unit tests exist.

---

## 6. Feature inventory (verified — nothing assumed)

| # | Feature | Exists? | Evidence / behaviour | Gaps |
|---|---|---|---|---|
| F1 | User registration | Yes | Identity Register page; assigns `User` role | Requires confirmed email; no email sender configured, so confirmation mail cannot be delivered |
| F2 | Login / logout | Yes | Identity cookie auth, default lockout and password policy | No custom lockout/rate limiting |
| F3 | Admin & customer roles | Yes | Roles seeded; `[Authorize(Roles=Admin)]` on admin controllers | Role names are `Admin` / `User` |
| F4 | Password reset / change / 2FA / manage account | Yes (scaffolded Identity) | Standard Identity pages | No task queue/provider configured. Rebuild MVP keeps **profile + change password only**; reset/verification/2FA/external logins excluded (D3, D7) |
| F5 | Book listing | Yes | Home page cards | No pagination, sorting, or book detail page |
| F6 | Book search | Yes | Title **prefix** match only | No author/genre text search, no full-text |
| F7 | Genre filtering | Yes | Dropdown on home page | — |
| F8 | Book management (CRUD) | Yes | `BookController` + views | Hard delete cascades order history |
| F9 | Book cover upload | Yes | `FileService`; 1 MB; jpg/jpeg/png | No MIME/content validation; delete failure surfaces as generic error |
| F10 | Genre management (CRUD) | Yes | `GenreController` + views | Hard delete cascades books and order lines |
| F11 | Shopping cart | Yes | One cart per user, created lazily | No stock validation on add; sold-out guard is UI-only |
| F12 | Cart quantity management | Yes | Increment on add, decrement on remove | No explicit quantity input; no max enforcement |
| F13 | Cart count badge | Yes | `/Cart/GetTotalItemInCart` | Counts lines, not units |
| F14 | Checkout | Yes | `CartRepository.DoCheckout` transaction | No payment gateway; no idempotency; no stock restore |
| F15 | Order creation | Yes | Order + OrderDetail, status Pending, IsPaid false | Price snapshot stored but not used in UI |
| F16 | Order history (customer) | Yes | `UserOrderController.UserOrders` | Uses live book price for totals |
| F17 | Order status management (admin) | Yes | `UpdateOrderStatus` | Any status can be set from any status (no transition rules) |
| F18 | Payment status management (admin) | Yes | `TogglePaymentStatus` flip | GET request; no payment data or audit |
| F19 | Stock management | Yes | Stock table, 1:1 per book, absolute quantity set | No restock on cancel/return/refund; no low-stock alerts |
| F20 | Admin dashboard | Partial | Static "Welcome" page | No KPIs/charts/data |
| F21 | Sales reports | No | — | Only the top-5 report exists; no revenue/sales summary, and none will be added in the MVP (D10) |
| F22 | Top-five-selling-books report | Yes | Stored procedure + date filter (default 7 days) | Publicly accessible; counts paid orders only; no export |
| F23 | Database seeding | Yes | `DbSeeder` | Hardcoded admin credentials (must not be migrated) |
| F24 | Deployment | Yes | Original deployment files | Hardcoded DB SA password in the original deployment config (must not be migrated) |
| F25 | Pagination, sorting, filtering beyond genre | No | — | Recommended addition |
| F26 | Order cancellation/return workflow | No | Status values exist; no user/admin action or restock | Decision needed |
| F27 | Notifications/alerts | UI only | `_Notifications` partial | No email notifications |

---

## 7. Business rules (as implemented)

1. One shopper = one cart (first cart found by `UserId`); cart is created on first add.
2. Adding a book that is already in the cart increments the line; the line unit price is captured only when the line is first created.
3. Decrementing to zero removes the line.
4. Add-to-cart is permitted regardless of stock; the home page hides the button when stock is 0 and the cart hides "+" when the line reaches stock.
5. Checkout requires: authenticated user, non-empty cart, a seeded `Pending` status, and a stock row per book with `quantity >= cart quantity`.
6. Checkout is atomic (single DB transaction): create order, copy lines, decrement stock, delete cart lines. Failure rolls back and shows a generic failure page.
7. New books created by an admin have **no stock row** until stock is managed, so they appear out of stock and cannot be checked out.
8. Orders start `Pending` and unpaid; admins change status and toggle payment independently.
9. Cancelling/returning/refunding an order does **not** restore stock.
10. Report counts units from paid, non-soft-deleted orders only, within an inclusive date range, top 5.
11. `IsDeleted` on `ShoppingCart` and `Order` is never set or filtered anywhere; it is dead schema.
12. Deleting a book deletes its cart lines and order lines (cascade); deleting a genre deletes its books (cascade), cascading further.

---

## 8. Security observations (original)

| ID | Severity | Finding | Recommendation for rebuild |
|---|---|---|---|
| S1 | High | `ReportsController` has no authorization; the `[Authorize]` attribute on `ReportRepository` is inert, so top-sales data is public | Require the admin role on all report endpoints; enforce in DRF permissions and add a test |
| S2 | High | Hardcoded admin credentials in `DbSeeder.cs` and `README.md` | Provision the first admin from environment variables or a CLI command with a generated/one-time password; never commit credentials |
| S3 | High | State-changing operations on GET: add/remove cart item, delete book, delete genre, toggle payment status | Mutations must be POST/PATCH/DELETE only; Django CSRF applies to session auth, DRF JWT endpoints require explicit method rules |
| S4 | High | Deleting a book/genre cascades into historical order lines | Use `PROTECT`/soft-delete for catalog entities and store name/author snapshots on order items |
| S5 | Medium | Cart/order business failures are silently swallowed (`catch { }`), so clients see generic failures | Raise typed exceptions and return structured 4xx/409 responses with machine-readable codes |
| S6 | Medium | Image upload validated by extension and size only; extension check is case-sensitive; no content-type/magic-byte check | Validate with Pillow, enforce 1 MB, allow only **JPG/JPEG/PNG/WEBP** (D4), randomize filenames, verify dimensions, serve from a media host |
| S7 | Medium | `ShoppingCart.UserId` and `Order.UserId` are not foreign keys to users | Real FK (`PROTECT` on orders) plus indexes |
| S8 | Medium | Money stored as `double`/SQL `float` | `DECIMAL(10,2)` INR and decimal arithmetic end-to-end (D1) |
| S9 | Medium | Order history shows live `Book.Price` instead of the stored `UnitPrice` snapshot | Use `UnitPrice` for all historical totals |
| S10 | Medium | No brute-force protection tuned for login/registration; default Identity lockout only | DRF throttling (per IP and per email), SimpleJWT lifetimes, refresh rotation/blacklist, structured auth-failure logging |
| S11 | Medium | Email confirmation required but no email provider configured | **Resolved:** no SMTP/email verification/password reset in MVP; registration signs the user in immediately (D3) |
| S12 | Low | Connection strings and server names committed; SA password in the original deployment config | `.env` + `django-environ`, `.env.example` with placeholders only |
| S13 | Low | No audit trail for status/payment changes | Add admin action log (recommended) |
| S14 | Low | No pagination; unbounded admin lists | Paginate all list endpoints |
| S15 | Low | No unique constraints on genre name or book name; duplicated seeded titles | Unique genre name; decide on title uniqueness; add search indexes |
| S16 | Low | No stock check on add-to-cart, enabling cart inflation | Enforce at add and at checkout (with row locking) |
| S17 | Info | HTTPS redirect + HSTS (production) present | Preserve; add secure cookie/JWT settings, CORS allow-list |
| S18 | Info | 2FA/external-login/default manage pages enabled but unconfigured | **Resolved:** excluded from the MVP (D7) — login/refresh/logout/profile/change password only |

No original credentials, passwords, or connection strings are reproduced in this plan.

---

## 9. Target architecture

### 9.1 High level

```
React SPA (Vite + Tailwind, JS)
        │  HTTPS / JSON  (Bearer JWT, refresh rotation)
        ▼
Django REST Framework API  ── SimpleJWT auth ── DRF permissions + throttling
        │
        ├── apps/accounts     custom User, roles, auth/profile endpoints
        ├── apps/books        catalog read + admin CRUD, image upload
        ├── apps/genres       taxonomy
        ├── apps/cart         cart & cart items
        ├── apps/orders       orders, order items, checkout service, statuses
        ├── apps/inventory    stock (1:1 book)
        ├── apps/reports      read-only aggregates (top-selling report only)
        └── apps/core         base models, permissions, pagination, exceptions, validators
        │
        ▼
Django ORM ── MySQL 8 (utf8mb4, InnoDB, DECIMAL money)
```

Rationale for the requested app split: each app owns one bounded concern; catalog (`books`, `genres`) is read-heavy and public, `orders`/`cart` are transactional, `inventory` is admin-only and can later move to its own service, `reports` is read-only and can be cached. `core` prevents copy-paste of permissions/pagination.

### 9.2 Proposed repository layout

```
onlinebookstore/                      # new project root (this workspace)
├── backend/
│   ├── manage.py
│   ├── pyproject.toml                # or requirements/{base,dev}.txt
│   ├── .env.example                  # placeholders only
│   ├── config/
│   │   ├── settings/ base.py, dev.py, prod.py
│   │   ├── urls.py
│   │   ├── wsgi.py / asgi.py
│   │   └── api_router.py             # /api/v1 router assembly
│   ├── apps/
│   │   ├── core/        models.py (TimeStampedModel), permissions.py, pagination.py,
│   │   │               exceptions.py, validators.py (image), mixins.py,
│   │   │               management/commands/seed_catalog.py
│   │   ├── accounts/    models.py (User), serializers.py, views.py, urls.py,
│   │   │               management/commands/create_admin.py, tests/
│   │   ├── genres/      models.py, serializers.py, views.py, urls.py, tests/
│   │   ├── books/       models.py, serializers.py, views.py, urls.py, filters.py, tests/
│   │   ├── cart/        models.py, serializers.py, views.py, services.py, urls.py, tests/
│   │   ├── orders/      models.py, serializers.py, views.py, services/checkout.py,
│   │   │               urls.py, tests/
│   │   ├── inventory/   models.py, serializers.py, views.py, urls.py, tests/
│   │   └── reports/     serializers.py, views.py, services.py, urls.py, tests/
│   ├── media/                        # uploaded covers (dev), git-ignored
│   └── scripts/                      # ad-hoc dev helpers only (seed is a management command)
├── frontend/
│   ├── index.html, vite.config.js, tailwind.config.js, postcss.config.js, package.json
│   └── src/
│       ├── main.jsx, App.jsx
│       ├── api/         client.js (axios), endpoints.js
│       ├── services/    authService.js, bookService.js, genreService.js,
│       │                cartService.js, orderService.js, stockService.js, reportService.js
│       ├── context/     AuthContext.jsx, CartContext.jsx, ToastContext.jsx
│       ├── hooks/       useAuth.js, useCart.js, useDebounce.js, usePagination.js
│       ├── routes/      AppRoutes.jsx, ProtectedRoute.jsx, AdminRoute.jsx
│       ├── layouts/     StoreLayout.jsx, AdminLayout.jsx, AuthLayout.jsx
│       ├── pages/
│       │   ├── public/  HomePage.jsx, LoginPage.jsx, RegisterPage.jsx, NotFoundPage.jsx
│       │   ├── customer/ CartPage.jsx, CheckoutPage.jsx, OrderSuccessPage.jsx,
│       │   │            OrderFailurePage.jsx, MyOrdersPage.jsx, OrderDetailPage.jsx,
│       │   │            ProfilePage.jsx (includes change-password form)
│       │   └── admin/   DashboardPage.jsx, BooksPage.jsx, BookFormPage.jsx,
│       │                GenresPage.jsx, GenreFormPage.jsx, AdminOrdersPage.jsx,
│       │                AdminOrderDetailPage.jsx, StockPage.jsx, StockFormPage.jsx,
│       │                ReportsPage.jsx
│       ├── components/  ui/ (Button, Input, Select, Modal, Table, Badge, Toast,
│       │                Pagination, Spinner, EmptyState, ConfirmDialog, PriceTag,
│       │                BookCover, QuantityStepper), store/ (BookCard, BookGrid,
│       │                GenreFilter, SearchBar, CartItemRow, CartSummary),
│       │                admin/ (Sidebar, StatCard, OrderStatusBadge, StockTable)
│       ├── utils/       format.js (INR ₹ currency, dates), constants.js, validators.js
│       └── styles/      index.css
├── docs/ (optional move of these planning docs) or keep at root
└── *.md (this planning set)
```

### 9.3 Backend component responsibilities

| Module | Owns | Exposes |
|---|---|---|
| `accounts` | Custom `User` (email login, role `ADMIN`/`CUSTOMER`), superuser flag, token issuance/refusal | `/auth/*`, `/me` |
| `genres` | `Genre` | public list; admin CRUD |
| `books` | `Book`, cover image validation, search/filter/pagination | public list/detail; admin CRUD |
| `cart` | `Cart` (one per user), `CartItem` (unique cart+book), stock-aware add/update | authenticated `/cart*` |
| `orders` | `Order`, `OrderItem`, `OrderStatus`, checkout service (transactional, row-locked stock), admin transitions | `/orders*`, `/admin/orders*` |
| `inventory` | `Stock` (1:1 book), absolute quantity set (no movement-history table in MVP) | `/admin/stock*` |
| `reports` | read-only top-selling query over `OrderItem`/`Order` (no sales summary — D10) | `/admin/reports/top-selling` |
| `core` | base timestamped model, `IsAdminRole`, `IsOwnerOrAdmin`, pagination, image validator, error format | shared |

### 9.4 Frontend architecture notes

- **Routing:** React Router; `ProtectedRoute` (any authenticated) and `AdminRoute` (role ADMIN) wrappers; admin area under `/admin/*` with `AdminLayout` sidebar mirroring the original admin layout; public store layout with navbar/cart badge/toasts.
- **State:** `AuthContext` holds the access token in memory + user profile; `CartContext` holds cart lines and count and is refreshed after mutations; `ToastContext` replaces `TempData` notifications.
- **API layer:** `api/client.js` (axios instance with `withCredentials` for the refresh cookie, bearer interceptor, `X-CSRFToken` from the `csrftoken` cookie on refresh/logout, 401 → silent refresh → retry → logout) and one service module per domain so components never call axios directly.
- **Styling:** Tailwind utility classes; small reusable primitives in `components/ui`; no Bootstrap.
- **Forms:** controlled components with client validation mirroring server rules; server field errors mapped to inputs.
- **Money:** INR (₹); format from decimal strings returned by the API (never `float` maths in JS).

### 9.5 Cross-cutting backend decisions

| Concern | Plan |
|---|---|
| Settings | `config/settings/{base,dev,prod}.py`, values from env via `django-environ`; `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `MEDIA_ROOT`, JWT lifetimes |
| Auth | SimpleJWT access (15 min, in memory) + refresh (7 days, HttpOnly Secure SameSite=Lax cookie) with CSRF header, rotation + blacklist (D6) |
| Authorization | DRF default `IsAuthenticated` for protected views; `IsAdminRole` for admin views; object-level checks for ownership |
| Validation | Serializers + model constraints; image validator in `core`; consistent error shape; search is title+author `icontains` (D14) |
| Errors | Custom exception handler returning `{ "detail": str, "code": str, "fields": {...} }` |
| Pagination | Page-number pagination (`page`, `page_size` capped at 50) on all list endpoints |
| Logging | Structured console logging; log checkout failures and admin mutations |
| Media | `MEDIA_ROOT` + `MEDIA_URL` in dev; object storage + signed URLs in prod; 1 MB, JPG/JPEG/PNG/WEBP, Pillow-validated (D4) |
| CORS | Allow-list from env; only the SPA origin |
| Testing | `pytest` + `pytest-django` + DRF APIClient; model/permission/checkout stock-race tests; frontend: Vitest + React Testing Library; Playwright E2E optional |
| Docs | `drf-spectacular` OpenAPI schema at `/api/schema` (recommended) |
| Infrastructure | Local Windows development: Python `venv` + `manage.py runserver`, Vite dev server (`npm run dev`), MySQL 8 installed locally; migrations run manually per developer; all services installed locally |

### 9.6 Implemented state (2026-12-11)

The target design above is in place. Verified specifics:

- **Repository layout:** matches §9.2. Additional concrete directories: `backend/demo_assets/covers/` (optional demo images), `backend/media/books/` (local uploads, git-ignored), and the five planning/progress documents at the repository root. The planned `frontend/src/components/ui` folder was not created; shared storefront components live in `frontend/src/components/store/` and page-specific styling stays in the pages.
- **API communication:** the SPA calls `/api/v1/*` through the Vite proxy (`/api` → `http://127.0.0.1:8000`). The Axios client keeps the access token in memory, attaches it as `Authorization: Bearer`, sends `X-CSRFToken` on refresh/logout, performs a single-flight silent refresh on `401`, and lets the browser set the multipart boundary for cover uploads.
- **Auth flow:** login/register return `{ user, access }` and set the HttpOnly refresh cookie plus a readable `csrftoken` cookie; refresh rotates and blacklists; reuse revokes the token family; logout and password change revoke sessions. Details are in README §9 and `API_PLAN.md` §3.
- **Customer workflows:** catalog (search/filter/ordering/pagination) → book detail with stock → cart (locked mutations, 1–99, stock-checked) → checkout (one atomic transaction, deterministic stock locks, line snapshots) → order confirmation/history/detail.
- **Admin workflows:** book list/create/edit/archive with optional cover replacement, genre management, order list/detail with D13 status transitions and D11 exactly-once restock, manual payment marking, inventory S1–S3, and the top-selling report. The dashboard landing page is intentionally static (D10).
- **Backend additions beyond the original plan:** the admin book read API (`GET /admin/books/`, `GET /admin/books/{id}/`) was added so the edit form can load archived books; creating a book also creates a zero-quantity stock row (IM10).
- **Deferred:** deployment, live payment gateway, email flows, sales summary, checkout idempotency keys, CI, and committed screenshots. The application is not deployed.

---

## 10. What this document does not cover

- **Implementation note (2026-12-11):** this bullet originally stated that only Phases 1–2 existed and that Phases 3+ were not implemented. That was true when the plan was written. The rebuild has since been delivered through the phases recorded in `DEVELOPMENT_PROGRESS.md`, including the customer and admin UIs. This document remains the architecture reference.
- Exact package versions are to be pinned during Phase 1.
- **D8 confirmed 2026-11-26:** no live data exists. The rebuild starts on a fresh MySQL database and recreates only genres, catalog, stock, and order statuses through an idempotent seed. No users, passwords, carts, or orders are migrated; server-side ETL is out of scope.
- **D1–D16 finalized 2026-11-26:** INR/`DECIMAL(10,2)`; no SMTP/verification/reset (D3); no 2FA/external logins/data export (D7); refresh cookie (D6); INR ₹ UI formatting; top-five report only, no sales summary (D10).
