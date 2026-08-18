# Deployment guide

Three free services, ~20 minutes: [Aiven](https://aiven.io) for a hosted
MySQL database, [Render](https://render.com) for the Node/Express API, and
[Vercel](https://vercel.com) for the static React frontend. All three have
genuinely free tiers as of writing (August 2026) that don't require a credit
card — see the "Why these three" note at the bottom if you'd rather use
something else (Railway, Fly.io, Netlify, PlanetScale, ...).

Every account below is created and owned by **you** — nothing here can be
automated on your behalf, so this is a guide to click through yourself
(each numbered step says exactly what to click).

## 0. Push the repo to GitHub

All three platforms deploy from a GitHub repo, so that has to exist first.
If you haven't already:

```bash
cd inventory-app
git init
git add .
git commit -m "Initial commit"
```

Create a new **empty** repo on [github.com/new](https://github.com/new)
(no README/gitignore — this repo already has them), then:

```bash
git remote add origin https://github.com/<your-username>/<repo-name>.git
git branch -M main
git push -u origin main
```

## 1. Database — Aiven MySQL

1. Sign up at [aiven.io](https://aiven.io) (no card required for the free
   plan).
2. **Create service** → choose **MySQL** → select the **Free** plan → pick
   any region → name it (e.g. `inventory-os-db`) → **Create service**.
3. Wait for the status to go from "Rebuilding" to "Running" (a minute or
   two). Open the service and copy the connection details from the
   **Overview** tab: **Host**, **Port**, **User**, **Password**,
   **Default database name** (usually `defaultdb`).
4. From your own machine, load the schema and seed data against it:
   ```bash
   cd backend
   mysql --host=<Host> --port=<Port> --user=<User> -p --ssl-mode=REQUIRED < schema.sql
   ```
   (schema.sql runs `CREATE DATABASE inventory_app`, so use that as
   `DB_NAME` below rather than Aiven's `defaultdb`.) Then point `.env` at
   the same connection details temporarily and run `npm run seed`, or reuse
   the same `mysql ... inventory_app < ...` pattern with a quick Node
   script — either way, `npm run seed` from your machine with `.env`
   pointed at Aiven is simplest.
5. Aiven's free plan **powers off after a period of inactivity** (with an
   email warning first) — if the app suddenly can't reach the DB after it's
   been idle a long time, log into Aiven and resume the service.

## 2. Backend — Render

1. Sign up at [render.com](https://render.com) with your GitHub account (no
   card required for the free plan).
2. **New** → **Web Service** → connect the repo you pushed in step 0.
3. Settings:
   - **Root directory:** `backend`
   - **Runtime:** Node
   - **Build command:** `npm install`
   - **Start command:** `npm start`
   - **Plan:** Free
4. **Environment** tab → add these variables (from your Aiven connection
   details in step 1):
   ```
   DB_HOST=<Aiven host>
   DB_PORT=<Aiven port>
   DB_USER=<Aiven user>
   DB_PASSWORD=<Aiven password>
   DB_NAME=inventory_app
   DB_SSL=true
   JWT_SECRET=<any long random string>
   ```
   (Optional — see README > Email notifications: `SMTP_HOST`, `SMTP_PORT`,
   `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. Skip these and the digest feature
   automatically falls back to a disposable Ethereal test inbox.)
5. **Create Web Service**. First deploy takes a few minutes. Once live,
   note the public URL (`https://<your-service>.onrender.com`) and confirm
   `https://<your-service>.onrender.com/api/health` returns `{"status":"ok"}`.
6. **Free-tier behavior to expect:** the service spins down after 15
   minutes of no traffic and takes ~30-60 seconds to wake back up on the
   next request — the first login after a quiet period will just look slow,
   not broken. A live portfolio demo link is worth mentioning this in the
   README/cover note so a visitor doesn't bounce during the cold start.

Alternatively, `backend/render.yaml` lets you use Render's **Blueprint**
flow (**New** → **Blueprint**) instead of setting the fields above by hand
— same result, fewer clicks, and it still prompts you for the secret values.

## 3. Frontend — Vercel

1. Sign up at [vercel.com](https://vercel.com) with your GitHub account (no
   card required).
2. **Add New** → **Project** → import the same repo.
3. Settings:
   - **Root directory:** `frontend`
   - **Framework preset:** Vite (auto-detected)
   - **Build command / Output directory:** auto-filled from
     `frontend/vercel.json` (`npm run build` / `dist`)
4. **Environment Variables** → add:
   ```
   VITE_API_URL=https://<your-render-service>.onrender.com/api
   ```
5. **Deploy**. Vercel gives you a `https://<project>.vercel.app` URL when
   it finishes.

Vite bakes `VITE_*` env vars into the build at build time — if you change
`VITE_API_URL` later, you need to **redeploy**, not just save the setting.

(Netlify works the same way and `frontend/netlify.toml` is included if
you'd rather use that — **Add new site** → import repo → root directory
`frontend` → it reads the toml automatically.)

## 4. Verify the live deployment

1. Open the Vercel URL. First load may take a few extra seconds while
   Render wakes up (see step 2.6).
2. Log in with a demo account from the README (`admin@inventoryapp.test` /
   `Admin123!`).
3. Click through Products, Stock, Movements, Purchase/Sales Orders, Scan to
   Count, Analytics, Alerts — confirm data loads and no console errors
   appear (browser devtools → Console).
4. If login fails or pages show a connection error, check (in order):
   Render's **Logs** tab for a DB connection error → double check
   `DB_HOST`/`DB_PORT`/`DB_SSL` match Aiven exactly → confirm Aiven's
   service is "Running" and not powered off → confirm `VITE_API_URL` on
   Vercel ends in `/api` and points at the right Render URL, then redeploy
   the frontend if you changed it.

## Why these three (and what else works)

Researched August 2026 — free tiers change, so re-check before relying on
this: Railway and Fly.io both removed their free allowances (Railway in
2023, Fly.io in 2024) and now require a card for a time-limited trial.
Render remains free for a Node web service with no card. PlanetScale
dropped its free tier in 2024. Aiven's free MySQL is still genuinely
free/unlimited-time, no card. Vercel's and Netlify's free static-hosting
tiers are both still generous and card-free — either works fine for this
frontend; Vercel is used above because its zero-config Vite detection is a
little smoother.
