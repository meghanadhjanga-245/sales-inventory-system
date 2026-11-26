# Northwind — Sales & Inventory Management

A wholesale sales console: products and stock, customers, sales orders, and a
manager-approval workflow with e-mail notifications on both sides of the
decision, plus a dashboard that reads the trade.

The assignment's stack is used as specified: **React.js** for the UI,
**FastAPI / Python** for the API, and **MySQL** for the database (SQLAlchemy is
the ORM; SQLite is accepted as a zero-setup development fallback).

## What the system does

- **Sign in** with a role — `manager`/`admin` can approve orders, `sales` can raise them.
- **Products & inventory** — catalogue CRUD, reorder levels, stock adjustments,
  and an immutable `stock_movements` trail for every change.
- **Customers** — accounts that receive order confirmations.
- **Orders** — build an order from the catalogue. Prices come from the server,
  never from the browser, and every line is checked against available stock.
- **Approval workflow** — an order at or above the configured threshold is
  created as `pending_approval`; managers and the manager inbox get an e-mail.
  Managers approve or reject (with a reason). The sales rep — and the customer,
  on confirmation — are e-mailed the outcome.
- **Inventory commit** — approval locks the product rows, re-checks stock,
  deducts it, writes stock movements and confirms the order in one transaction.
  Rejection leaves inventory untouched; cancelling a confirmed order returns it.
- **Dashboard** — confirmed revenue, 30-day revenue, pending approvals, stock
  value, a 14-day revenue chart, top products, recent orders and reorder alerts.
- **Notifications** — every rendered e-mail is stored in an in-app outbox.

## Layout

```
backend/
  app/
    main.py            FastAPI app, CORS, error handlers, startup seeding
    config.py          settings from .env (DB URL, threshold, SMTP)
    db.py              engine + session factory (MySQL or SQLite)
    models.py          User, Product, Customer, SalesOrder(+Item), StockMovement, AppSetting, EmailLog
    schemas.py         Pydantic request/response models and validation
    security.py        PBKDF2 password hashing, JWT access tokens
    deps.py            bearer-token auth + role gates
    services/
      orders.py        order validation, approval gate, stock allocation
      mailer.py        SMTP delivery with a database outbox and safe failures
      notifications.py approval-request / decision e-mail copy
    routers/           auth, products, customers, orders, dashboard, settings
    seed.py            demo catalogue, customers and four weeks of orders
  tests/               pytest suite over the order workflow
src/
  app/pages/           Dashboard, Orders, NewOrder, OrderDetail, Approvals,
                       Products, Customers, Notifications, Settings, Login
  app/lib/             typed API client, auth context, formatting helpers
  app/components/      shell/sidebar, design primitives, charts
```

## Run it

### 1. API

```sh
cd backend
python -m venv .venv
.venv/Scripts/python -m pip install -r requirements.txt   # macOS/Linux: .venv/bin/python
cp .env.example .env
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000
```

Interactive API docs: <http://127.0.0.1:8000/docs>.

On first start the tables are created and demo data is seeded.

### 2. Web

```sh
bun install
bun run dev        # http://127.0.0.1:5173 (or the port Vite picks)
```

`VITE_API_URL` (see `.env.example`) defaults to `http://127.0.0.1:8000`.

### 3. MySQL

`backend/.env` defaults to MySQL:

```
DATABASE_URL=mysql+pymysql://northwind:northwind@127.0.0.1:3306/sales_inventory?charset=utf8mb4
```

`docker compose up -d` starts a matching MySQL 8 instance. Create the schema
once (`CREATE DATABASE sales_inventory`) — the API creates the tables itself.
Without a MySQL server, set `DATABASE_URL=sqlite:///./sales.db` to run the same
models on SQLite.

## Demo accounts

| Role    | Email                     | Password     |
| ------- | ------------------------- | ------------ |
| Manager | `manager@northwind.com`  | `manager123` |
| Sales   | `sales@northwind.com`    | `sales123`   |
| Admin   | `admin@northwind.com`    | `admin123`   |

The seeded approval threshold is **$2,500**. One seeded order is already waiting
in Approvals.

## E-mail

`SMTP_HOST` empty → messages are still rendered and stored in the outbox as
`simulated`, which keeps the workflow demonstrable offline. Set `SMTP_HOST`,
`SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` and `SMTP_FROM` for real delivery.
Delivery failures are recorded as `failed` and never roll back an order.

## Tests

```sh
cd backend && .venv/Scripts/python -m pytest      # 12 workflow tests
bun test tests                                     # formatting helpers
bun run typecheck
```

The backend suite runs a real in-memory database and covers: immediate
confirmation under the threshold, the approval wait, approval deducting stock,
rejection leaving stock intact, stock shortfalls, a race where stock disappears
before approval, role enforcement, cancellation restoring stock, and the
dashboard aggregates.

## API surface

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/api/auth/login` | returns a bearer JWT |
| GET | `/api/auth/me` | current user |
| GET | `/api/products` | search, category, `low_stock` |
| POST/PATCH | `/api/products`, `/api/products/{id}` | manager/admin |
| POST | `/api/products/{id}/adjustments` | signed stock movement |
| GET | `/api/products/{id}/movements` | audit trail |
| GET/POST | `/api/customers` | directory |
| GET | `/api/orders` | filter by status, search |
| POST | `/api/orders` | validates stock, routes by threshold |
| POST | `/api/orders/{id}/approve` | manager/admin, re-checks stock |
| POST | `/api/orders/{id}/reject` | reason required |
| POST | `/api/orders/{id}/cancel` | restores stock when confirmed |
| GET | `/api/dashboard/summary` | aggregates |
| GET/PATCH | `/api/settings` | approval threshold, manager inbox |
| GET | `/api/notifications` | e-mail outbox |
