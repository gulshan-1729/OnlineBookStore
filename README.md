# Online Book Store

A full-stack online bookstore built using **Python, Django REST Framework, React and MySQL**.

Customers can browse books, manage their cart, place orders and track purchases. Administrators can manage books, orders, inventory and view sales information through a dashboard.

## Features

### Customer
- Register, login and manage profile.
- Browse, search and filter books.
- View book details, prices, covers and stock.
- Add, update and remove cart items.
- Checkout and place orders.
- View order history and order details.

### Admin
- Dashboard with statistics and sales overview.
- Manage books, genres and book covers.
- Manage customer orders and payment status.
- View and update inventory.
- View top-selling books and inventory alerts.

## Technology Stack

| Backend | Frontend | Database |
|---|---|---|
| Python | React 19 | MySQL 8 |
| Django 5.2 | Vite 8 | |
| Django REST Framework | Tailwind CSS | |
| SimpleJWT | Axios | |

## Project Structure

```text
OnlineBookStore/
├── backend/
│   ├── apps/
│   ├── config/
│   ├── media/
│   └── manage.py
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   ├── services/
│   │   └── routes/
│   └── package.json
│
├── README.md
├── API_PLAN.md
├── DATABASE_DESIGN.md
└── PROJECT_ARCHITECTURE.md
```

## Installation and Setup

### Requirements
- Python 3.12+
- Node.js 20.19+ or newer
- MySQL 8
- Git

### 1. Clone the repository

```bash
git clone https://github.com/gulshan-1729/OnlineBookStore.git
cd OnlineBookStore
```

### 2. Backend Setup

Open a terminal:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements/dev.txt
Copy-Item .env.example .env
```

Configure your database connection and Django secret key in `backend/.env`.

Create a MySQL database named `onlinebookstore`.

Run the following commands:

```powershell
python manage.py migrate
python manage.py seed_catalog
python manage.py create_admin --email your-email@example.com
python manage.py runserver
```

The seed command is intended for initial catalogue setup. It creates the demo genres, books and stock records without creating an admin account.

### 3. Frontend Setup

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

### 4. Open the Application

| Application | URL |
|---|---|
| Storefront | http://localhost:5173/ |
| Admin Panel | http://localhost:5173/admin |
| Backend API | http://127.0.0.1:8000/api/v1/ |
| Swagger Docs | http://127.0.0.1:8000/api/docs |

## Security and Important Implementation

- JWT-based authentication and role-based permissions.
- Argon2id password hashing.
- CSRF protection and secure refresh-token cookies.
- Server-side validation and API throttling.
- Atomic database transactions during checkout.
- Stock locking to prevent overselling.
- Order-item snapshots to preserve purchase history.

## Testing

**Backend** (from `backend/`):

```bash
pytest
ruff check .
```

**Frontend** (from `frontend/`):

```bash
npm test
npm run lint
npm run build
```

## Current Limitations

- The application is not deployed; it runs locally.
- No live payment gateway is integrated.
- Email verification and password reset are not implemented.
- Book covers use local media storage.

## Documentation

For more technical details, see:

- `API_PLAN.md` – API endpoints and request details.
- `DATABASE_DESIGN.md` – Database structure and relationships.
- `PROJECT_ARCHITECTURE.md` – Application architecture.
- `MIGRATION_PLAN.md` – Migration decisions and planning.
- `DEVELOPMENT_PROGRESS.md` – Development progress and implementation history.

## Author

**Gulshan Sharma**

GitHub: https://github.com/gulshan-1729

Repository: https://github.com/gulshan-1729/OnlineBookStore

Built as a portfolio project to demonstrate full-stack development using Python, Django REST Framework, React and MySQL.
