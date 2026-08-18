# Inventory OS — Frontend

React (Vite) + Tailwind CSS v4 single-page app for the inventory management API.

## Stack

- React 19 + React Router v7
- Tailwind CSS v4 (`@tailwindcss/vite`, CSS-first theme in `src/index.css`)
- TanStack Query v5 for all server-state (fetching, caching, mutations)
- Recharts for the ABC and valuation charts
- react-hot-toast for notifications, lucide-react for icons

## Setup

```bash
npm install
cp .env.example .env      # point VITE_API_URL at your backend, defaults to http://localhost:4000/api
npm run dev                # http://localhost:5173
```

Requires the backend (`../backend`) running and seeded — see the root README.

## Project structure

```
src/
├── api/            thin fetch wrappers, one file per backend resource
├── components/
│   ├── charts/     Recharts + custom chart components (dataviz-skill compliant)
│   ├── layout/     Sidebar, Topbar, AppLayout
│   └── ui/         Button, Card, Modal, DataTable, Badge, Field, StatTile, ...
├── context/        AuthContext (JWT session, persisted to localStorage)
├── hooks/          useAuth
├── pages/          one component per route
├── utils/          formatting, chart color constants, analytics aggregation
└── lib/apiClient.js  axios instance, auth header + 401 handling
```

## Notes for future work

- The production bundle is a single ~750KB (227KB gzip) chunk — fine for a
  demo, but if this grows further, route-level `React.lazy()` code-splitting
  (one chunk per page) would be the next step.
- No test suite is wired up yet beyond the Playwright smoke script at the
  repo root (`../e2e-check.js`). Vitest + React Testing Library would be the
  natural next addition for component-level coverage.
- Dark mode isn't implemented. The color tokens in `src/index.css` are
  already named semantically (`--color-surface`, `--color-ink`, etc.) so a
  dark variant could be layered in without touching component code.
