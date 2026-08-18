# Inventory OS

A full-stack, multi-warehouse inventory management system built as a freelance
portfolio piece — FIFO-costed stock movements, a full audit trail, role-based
access, and an analytics layer (ABC classification, stock aging, turnover,
live valuation) on top of a normalized MySQL schema.

This session picked up an existing backend scaffold (schema, auth, products,
movements, analytics) and built out the entire React frontend, plus a handful
of small backend endpoints the frontend needed that hadn't been written yet.

## Live demo

**[inventory-os-six.vercel.app](https://inventory-os-six.vercel.app)**

| Role | Email | Password |
|---|---|---|
| Admin | `admin@inventoryapp.test` | `Admin123!` |
| Warehouse staff | `staff@inventoryapp.test` | `Staff123!` |
| Viewer | `viewer@inventoryapp.test` | `Viewer123!` |

Sign in as **Admin** to see everything; **Viewer** demonstrates the read-only
role. The login screen has one-click buttons for each.

> **The first load can take up to a minute.** The API runs on Render's free
> tier, which sleeps after 15 minutes of inactivity and takes ~30-60 seconds
> to wake. It's slow once, then normal. Hosted on Vercel (frontend), Render
> (API) and Aiven (MySQL) — see [DEPLOYMENT.md](DEPLOYMENT.md).

## Screenshots

| | |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| ![Analytics — stock aging](docs/screenshots/analytics-aging.png) | ![Add product](docs/screenshots/products-modal.png) |
| ![Purchase orders](docs/screenshots/purchase-orders.png) | ![Sales orders](docs/screenshots/sales-orders.png) |
| ![Scan to count](docs/screenshots/scan-to-count.png) | ![Print QR labels](docs/screenshots/print-labels.png) |

## Tech stack

- **Backend:** Node.js, Express, MySQL (`mysql2`), JWT auth, bcrypt password hashing, Nodemailer (SMTP or disposable Ethereal test inbox)
- **Frontend:** React 19 (Vite), Tailwind CSS v4, TanStack Query v5, Recharts, react-hot-toast, lucide-react, `html5-qrcode` + `qrcode.react` (route-level code-split)
- **Dev/QA:** three Playwright smoke tests (`e2e-check.js`, `e2e-orders-check.js`, `e2e-scan-check.js`) that log in, exercise every page/role/flow, and check for console errors — see Testing below

## Project structure

```
inventory-app/
├── backend/
│   ├── schema.sql
│   ├── migrations/
│   │   ├── 001_add_warehouse_to_orders.sql  # NEW — for DBs created before orders shipped
│   │   └── 002_add_adjustment_movement_type.sql  # NEW — for DBs created before Scan to Count shipped
│   ├── seed.js                          # NEW — realistic demo data generator
│   ├── scripts/
│   │   ├── send-digest.js               # NEW — cron-friendly digest sender
│   │   └── setup-remote-db.js           # NEW — load schema into a hosted DB, no mysql CLI needed
│   ├── render.yaml                      # NEW — Render Blueprint (see DEPLOYMENT.md)
│   ├── package.json
│   ├── .env.example
│   └── src/
│       ├── server.js
│       ├── config/db.js
│       ├── middleware/auth.middleware.js
│       ├── services/
│       │   ├── stock.service.js          # NEW — shared receipt/issue(FIFO)/transfer logic
│       │   └── email.service.js          # NEW — alerts + expiry digest, SMTP or Ethereal
│       ├── controllers/
│       │   ├── auth.controller.js
│       │   ├── products.controller.js
│       │   ├── movements.controller.js   # refactored onto stock.service.js; history now
│       │   │                             # includes performed-by name + warehouse names
│       │   ├── analytics.controller.js
│       │   ├── warehouses.controller.js  # NEW
│       │   ├── suppliers.controller.js   # NEW
│       │   ├── stock.controller.js       # NEW — per-warehouse stock view
│       │   ├── alerts.controller.js      # NEW — reorder alert list + status updates
│       │   ├── purchase-orders.controller.js  # NEW — draft/approve/receive
│       │   ├── sales-orders.controller.js     # NEW — draft/confirm/fulfill (FIFO)
│       │   └── notifications.controller.js    # NEW — on-demand digest send
│       └── routes/                       # one file per controller above
├── frontend/                             # NEW — full React app, see frontend/README.md
│   ├── vercel.json                       # NEW — Vercel config (see DEPLOYMENT.md)
│   └── netlify.toml                      # NEW — Netlify alternative
├── docs/
│   └── screenshots/                      # curated screenshots used by this README
├── DEPLOYMENT.md                         # NEW — step-by-step live deployment guide
├── e2e-check.js                          # NEW — Playwright smoke test (core flows)
├── e2e-orders-check.js                   # NEW — Playwright smoke test (orders flows)
└── e2e-scan-check.js                     # NEW — Playwright smoke test (barcode/QR flows)
```

## Getting started

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env      # fill in your MySQL credentials + a JWT secret
mysql -u root -p < schema.sql
npm run seed               # populates realistic demo data — see warning below
npm run dev                # http://localhost:4000/api  (requires nodemon; `npm start` also works)
```

`npm run seed` **truncates every table first**, then creates 3 users (one per
role), 3 warehouses, 4 suppliers, 16 products (each with a barcode equal to
its SKU — see Barcode/QR below), ~55 batches spread across
active/slow-moving/dead-stock aging bands, matching stock movements, a
handful of purchase orders and sales orders in every status (draft through
received/fulfilled), and reorder alerts for anything at/below min stock —
enough for every screen in the frontend to have real, internally-consistent
data (stock levels are rebuilt from the batch rows themselves, so valuation,
the stock view, and order history can never disagree). Only run it against a
database you're happy to wipe.

If your database predates a feature added mid-project, run the matching
migration first (a fresh `schema.sql` already includes both — skip these on
a new database):

```bash
mysql -u root -p inventory_app < migrations/001_add_warehouse_to_orders.sql       # before Purchase/Sales Orders
mysql -u root -p inventory_app < migrations/002_add_adjustment_movement_type.sql  # before Scan to Count
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.example .env       # VITE_API_URL, defaults to http://localhost:4000/api
npm run dev                 # http://localhost:5173
```

### Demo logins (created by `npm run seed`)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@inventoryapp.test` | `Admin123!` |
| Warehouse staff | `staff@inventoryapp.test` | `Staff123!` |
| Viewer | `viewer@inventoryapp.test` | `Viewer123!` |

The login screen has one-click buttons that fill these in for you.

## API reference

```
POST   /api/auth/register
POST   /api/auth/login

GET    /api/products
GET    /api/products/:id
POST   /api/products              (admin, warehouse_staff)
PUT    /api/products/:id          (admin, warehouse_staff)
DELETE /api/products/:id          (admin)

GET    /api/warehouses                                   # NEW
GET    /api/warehouses/:id                                # NEW
POST   /api/warehouses            (admin, warehouse_staff) # NEW
PUT    /api/warehouses/:id        (admin, warehouse_staff) # NEW
DELETE /api/warehouses/:id        (admin)                  # NEW

GET    /api/suppliers                                     # NEW
GET    /api/suppliers/:id                                  # NEW
POST   /api/suppliers             (admin, warehouse_staff) # NEW
PUT    /api/suppliers/:id         (admin, warehouse_staff) # NEW
DELETE /api/suppliers/:id         (admin)                  # NEW

GET    /api/stock?warehouse_id=&product_id=&low_stock=     # NEW — per-warehouse stock levels

POST   /api/movements/receipt     (admin, warehouse_staff)
POST   /api/movements/issue       (admin, warehouse_staff)
POST   /api/movements/transfer    (admin, warehouse_staff)
POST   /api/movements/adjustment  (admin, warehouse_staff)  # NEW — cycle-count reconciliation (Scan to Count)
GET    /api/movements?product_id=&warehouse_id=&movement_type=

GET    /api/alerts?status=                                 # NEW
PATCH  /api/alerts/:id            (admin, warehouse_staff)  # NEW

GET    /api/purchase-orders?status=&supplier_id=                    # NEW
GET    /api/purchase-orders/:id                                     # NEW
POST   /api/purchase-orders       (admin, warehouse_staff)          # NEW
PATCH  /api/purchase-orders/:id/approve  (admin, warehouse_staff)   # NEW
PATCH  /api/purchase-orders/:id/cancel   (admin, warehouse_staff)   # NEW
POST   /api/purchase-orders/:id/receive  (admin, warehouse_staff)   # NEW — books stock (FIFO batch per line)

GET    /api/sales-orders?status=&warehouse_id=                      # NEW
GET    /api/sales-orders/:id                                        # NEW
POST   /api/sales-orders          (admin, warehouse_staff)          # NEW
PATCH  /api/sales-orders/:id/confirm     (admin, warehouse_staff)   # NEW
PATCH  /api/sales-orders/:id/cancel      (admin, warehouse_staff)   # NEW
POST   /api/sales-orders/:id/fulfill     (admin, warehouse_staff)   # NEW — issues stock FIFO, all-or-nothing

POST   /api/notifications/send-digest  (admin)              # NEW — emails open alerts + batch expiries on demand

GET    /api/analytics/abc
GET    /api/analytics/aging
GET    /api/analytics/turnover?days=
GET    /api/analytics/valuation
```

Every route above `authenticate`s via JWT; roles in parentheses are additional
`authorize(...)` requirements. Everything else (all `GET`s) is open to any
signed-in role, including `viewer`.

### Why the new endpoints

The handoff brief's frontend requirements — a per-warehouse stock view,
movement forms with warehouse/supplier dropdowns, and a reorder-alerts panel —
need warehouse, supplier, stock-by-warehouse, and alert data that the
`warehouses`, `suppliers`, `stock_levels`, and `reorder_alerts` **tables**
already covered, but no controllers/routes existed yet to read (or, for
warehouses/suppliers, write) them. These four small additions follow the
exact pattern of `products.controller.js` — same file layout, same
async/await + try/catch style, same auth middleware usage — and don't change
any existing endpoint's contract. `movements.controller.js`'s `listMovements`
got one backward-compatible addition: the response now also includes
`performed_by_name`, `warehouse_from_name`, and `warehouse_to_name` (left
joins), since a movement history page that just shows numeric warehouse/user
IDs isn't much of an audit trail.

## Key implementation detail (unchanged from the original scaffold)

Stock issue logic consumes batches **FIFO** (oldest `received_date` first) and
updates `batches.quantity_remaining` accordingly — this is what makes
`/api/analytics/valuation` accurate, since it sums
`quantity_remaining * unit_cost` per batch rather than using a single average
cost. Keep this pattern if LIFO/weighted-average is added later as a
togglable option.

All four ways stock can move — manual receipt/issue/transfer *and* PO
receiving / SO fulfillment — now funnel through
`backend/src/services/stock.service.js`, so the FIFO logic, the
`stock_levels` bookkeeping, and the reorder-alert check live in exactly one
place instead of being duplicated per caller.

## Purchase & sales orders

Both follow a small status machine backed by the existing `purchase_orders`/
`sales_orders` + `*_items` tables (a `warehouse_id` column was added to each
— see the migration note above): **draft → approved/confirmed →
received/fulfilled**, with **cancel** available from either of the first two
states. Creating an order just writes rows; nothing touches stock until:

- **Receiving** a purchase order books every line item into stock — one new
  `batches` row + `receipt` movement per item, via `stock.service.js`'s
  `receiveStock`, in a single DB transaction (all lines succeed or none do).
- **Fulfilling** a sales order issues every line item **FIFO** via the same
  `issueStockFIFO` the manual "Goods issue" form uses, also one transaction —
  if any line has insufficient stock, the whole fulfillment rolls back, so an
  order is never left half-shipped.

The frontend's create form is a small reusable line-item builder
(`components/ui/LineItemsEditor.jsx`) shared by both order types; the list
page doubles as a detail view (click a row) with status-appropriate actions
in both the row and the detail modal.

## Email notifications

`POST /api/notifications/send-digest` (admin-only; also a "Send test digest"
button on the Alerts page) emails a digest of open reorder alerts, batches
that already expired but are still in stock, and batches expiring within 30
days.

No SMTP configuration is required to try it: if `SMTP_HOST` / `SMTP_USER` /
`SMTP_PASS` aren't set in `.env`, the backend automatically creates a free,
disposable [Ethereal](https://ethereal.email) test inbox on first send.
Nothing is really delivered, but the entire send path — data query, HTML
rendering, SMTP handshake — is genuinely exercised, and the response (and the
UI toast) includes a preview link where you can see the rendered email in a
browser. Set the `SMTP_*` vars (see `.env.example`) to send through a real
mailbox instead — Gmail with an app password, SendGrid, Mailgun, or your
host's own SMTP relay all work with no code changes.

To schedule it instead of clicking a button, `backend/scripts/send-digest.js`
is a standalone script that reuses the same service:

```bash
node scripts/send-digest.js you@example.com
# or: npm run send-digest -- you@example.com
```

Point a real cron entry (or your host's scheduled-job feature) at it, e.g.
`0 7 * * *` for a 7am daily digest.

## Barcode / QR scan-to-count

Every seeded product has a `barcode` equal to its SKU (a QR/barcode encoding
the SKU is exactly what a warehouse would print on a bin/shelf label — real
UPC/EAN codes aren't needed for internal-use tracking). The **Scan to
Count** page has two tabs:

- **Scan to Count** — pick a warehouse, then scan a QR/barcode with the
  device camera (`html5-qrcode`) or type it manually. Either path resolves
  to the same lookup, so the manual field also doubles as the input for a
  USB/Bluetooth handheld barcode scanner — those work by "typing" the
  decoded code into whatever field has focus, so no special integration is
  needed. Once matched, it shows the system quantity at that warehouse next
  to a "counted quantity" field; submitting posts the difference as a new
  `adjustment` movement (positive = stock found, negative = shrinkage; a
  matching count posts nothing) via a new `POST /api/movements/adjustment`
  endpoint built on the same shared `stock.service.js` used everywhere else
  — a decrease that drops stock to/below its minimum still raises a reorder
  alert, same as a manual goods issue would.
- **Print Labels** — a printable sheet of QR codes (`qrcode.react`), one per
  product, filterable by search, via a dedicated print stylesheet so the
  printed page shows just the label grid, not the app chrome.

The camera path was verified with a **real decode**, not just a UI check:
Chromium's `--use-fake-device-for-media-stream` +
`--use-file-for-fake-video-capture` flags fed a generated QR video into
`getUserMedia`, and `html5-qrcode` genuinely decoded it and matched the
correct product — see Testing below.

This page is route-level code-split (`React.lazy`) since `html5-qrcode` is a
sizeable dependency that only this one route needs.

## What's built

- **Auth:** login screen, JWT persisted client-side, role-aware nav and
  action buttons (viewer is read-only everywhere; warehouse_staff can move
  stock and edit products/warehouses/suppliers; only admin can delete or
  manage users at the API level)
- **Product catalog:** search, category filter, create/edit modal, delete
  with confirmation
- **Stock by warehouse:** warehouse tabs (+ "all warehouses"), low-stock
  filter, search, status badges on exceptions only
- **Movements:** tabbed receipt/issue/transfer form (with a live "available
  now" preview for issue/transfer), filterable movement history
- **Analytics:** ABC chart + full classification table, stock-aging
  distribution + color-coded table, turnover table with an inline
  magnitude bar, valuation hero number + top-products chart + full line
  table
- **Reorder alerts:** open/ordered/dismissed tabs, status actions, a live
  badge count in the sidebar and topbar, and an admin-only "Send test
  digest" button that emails the alert + expiry digest on demand
- **Purchase orders:** status tabs, create modal with a multi-line-item
  builder, approve/receive/cancel actions, a detail modal with the full
  line-item breakdown
- **Sales orders:** same pattern — status tabs, line-item builder,
  confirm/fulfill/cancel actions, detail modal
- **Scan to Count:** camera or manual barcode/QR lookup, live system-vs-
  counted comparison, posts a real `adjustment` stock movement; a second
  tab prints a QR label sheet for every product
- **Dashboard:** KPI row, ABC + aging summary charts, recent activity feed
- Responsive layout (mobile drawer nav), toasts for every mutation, loading
  skeletons and empty states throughout, a global error toast for failed
  first-loads

Chart and status colors follow a validated, documented palette (see the
`dataviz` design method this session used) rather than eyeballed colors —
categorical hues are CVD-checked, ABC bands use an ordinal one-hue ramp
instead of arbitrary colors, and every status color ships with an icon and a
text label, never color alone.

## Deployment

Configs are ready for a free-tier stack (Render for the API, Vercel/Netlify
for the frontend, Aiven for hosted MySQL) — see **[DEPLOYMENT.md](DEPLOYMENT.md)**
for the full step-by-step walkthrough, including why this particular stack
and what to check if the live version doesn't come up.

## What's next

Everything in the original brief is built and deployed. Natural next steps
if this were a real product rather than a portfolio piece:

- Stock take sessions (count a whole warehouse in one pass, review the
  variances together, then post them as a batch — today Scan to Count posts
  each adjustment immediately)
- Supplier lead times feeding the reorder point, so alerts fire early enough
  to actually restock in time
- CSV import/export for the product catalogue and stock levels, which is
  usually the first thing asked for when migrating off spreadsheets

## Testing

Three Playwright scripts at the repo root exercise the running app end to end:

- **`e2e-check.js`** — core flows: logs in as admin, creates/edits/deletes a
  product, filters stock by warehouse, runs a real goods-receipt movement,
  clicks through all four analytics tabs, updates an alert's status, logs
  out, confirms the viewer role can't see write actions, and checks the
  mobile layout.
- **`e2e-orders-check.js`** — purchase/sales orders: creates a PO and walks
  it approve → receive, creates an SO and walks it confirm → fulfill,
  verifies the detail modal, and confirms the viewer role can't see order
  actions.
- **`e2e-scan-check.js`** — barcode/QR: manual barcode lookup, the counted-
  quantity → adjustment flow, the "no match" state, the QR label sheet +
  search filter, and viewer read-only gating. Launched with Chromium's
  `--use-fake-device-for-media-stream` flag so the camera path (not just
  manual entry) genuinely exercises `html5-qrcode` — a real decode of a
  synthetic QR video (via `--use-file-for-fake-video-capture`) was verified
  manually during development; see the Barcode/QR section above.

All three capture every browser console error/warning along the way and
exit non-zero on any failed check.

```bash
# with both the backend (port 4000) and frontend (port 5173) running:
npm install -g playwright   # only if not already installed
node e2e-check.js
node e2e-orders-check.js
node e2e-scan-check.js
```

These are smoke tests coupled to current UI text/labels, not a maintained CI
suite — treat them as a starting point (or a demonstration of the flows
worth covering) rather than something to run unattended in CI as-is.
