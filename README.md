# StoreHub — Production-Ready Inventory Management

A full-stack inventory management system with real authentication,
PostgreSQL database, and one-click deployment.

---

## What's inside

```
storehub/
├── backend/          Node.js + Express + TypeScript API
│   ├── prisma/       Database schema + seed data
│   └── src/
│       ├── modules/  auth, items, requests, transactions, users, reporting, flags
│       ├── middleware/ auth guard, error handler, rate limiter
│       └── utils/    JWT, pagination, response helpers
└── frontend/         React + TypeScript + Vite
    └── src/
        ├── api/      Typed API client (axios)
        ├── hooks/    useAuth, useToast
        ├── pages/    One component per route
        └── components/ Shared UI, Layout
```

---

## Local development (on your computer)

### Prerequisites — install these first

1. **Node.js 20+** → https://nodejs.org (download the LTS version)
2. **PostgreSQL** → https://www.postgresql.org/download/
   - After installing, create a database called `storehub`

### Step 1 — Clone and install

```bash
# In your terminal:
cd storehub/backend
npm install

cd ../frontend
npm install
```

### Step 2 — Set up environment variables

```bash
# In the backend/ folder:
cp .env.example .env
```

Open `.env` in any text editor and fill in:

```
DATABASE_URL=postgresql://postgres:yourpassword@localhost:5432/storehub
JWT_ACCESS_SECRET=any-random-string-at-least-32-characters-long-abc123xyz
JWT_REFRESH_SECRET=another-different-random-string-at-least-32-characters
```

### Step 3 — Set up the database

```bash
# In backend/ folder:
npm run db:push    # Creates all tables
npm run db:seed    # Adds demo users and items
```

### Step 4 — Start the servers

Open **two terminal windows**:

**Terminal 1 (backend):**
```bash
cd storehub/backend
npm run dev
# You should see: 🚀 StoreHub API running on port 4000
```

**Terminal 2 (frontend):**
```bash
cd storehub/frontend
npm run dev
# You should see: Local: http://localhost:5173
```

Open http://localhost:5173 in your browser.

---

## Deploy to Railway (free, 5 minutes)

Railway is the recommended host. It handles the server AND the database.

### Step 1 — Create accounts

1. Go to https://railway.app and sign up with GitHub
2. Go to https://github.com and create an account if you don't have one

### Step 2 — Push code to GitHub

```bash
# In the storehub/ root folder:
git init
git add .
git commit -m "Initial commit"
# Follow GitHub's instructions to create a new repo and push
```

### Step 3 — Deploy on Railway

1. Go to https://railway.app/new
2. Click **"Deploy from GitHub repo"**
3. Select your `storehub` repository
4. Railway will detect the `railway.toml` and start building

### Step 4 — Add PostgreSQL database

1. In your Railway project, click **"+ New"**
2. Choose **"Database" → "PostgreSQL"**
3. Railway automatically sets `DATABASE_URL` — you don't need to do anything

### Step 5 — Set environment variables in Railway

Click your backend service → **Variables** tab → Add these:

| Variable | Value |
|---|---|
| `JWT_ACCESS_SECRET` | Any 50+ character random string |
| `JWT_REFRESH_SECRET` | A different 50+ character random string |
| `CORS_ORIGIN` | Your frontend URL (Railway gives you one) |
| `NODE_ENV` | `production` |

To generate secure secrets, run this in your terminal:
```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Step 6 — Deploy frontend

1. In Railway, click **"+ New" → "GitHub Repo"** again
2. Select the same repo but set **Root Directory** to `frontend`
3. Set build command: `npm run build`
4. Set start command: `npx serve dist`
5. Add environment variable: `VITE_API_URL` = your backend Railway URL

Your app is now live. 🎉

---

## Demo accounts

| Role | Employee ID | Password |
|---|---|---|
| Admin | ADMIN01 | admin123 |
| Employee | EMP101 | pass123 |
| Employee | EMP102 | pass123 |

**Change these passwords immediately after first login in production.**

---

## API endpoints

All endpoints are under `/api/v1/`.

| Method | Path | Description | Auth |
|---|---|---|---|
| POST | /auth/login | Login | Public |
| POST | /auth/refresh | Refresh access token | Cookie |
| POST | /auth/logout | Logout | User |
| GET | /auth/me | Current user | User |
| GET | /items | List items (with filters) | User |
| POST | /items | Create item | Admin |
| PATCH | /items/:id | Update item | Admin |
| DELETE | /items/:id | Soft delete item | Admin |
| POST | /items/:id/restock | Add stock | Admin |
| GET | /requests | List requests | User |
| POST | /requests | Submit request | User |
| POST | /requests/:id/approve | Approve | Admin |
| POST | /requests/:id/reject | Reject | Admin |
| POST | /requests/:id/cancel | Cancel own request | User |
| POST | /requests/:id/issue | Issue (optimistic lock) | Admin |
| GET | /transactions | Transaction ledger | User |
| GET | /transactions/export | Download CSV | Admin |
| GET | /users | List users | Admin |
| POST | /users | Create user | Admin |
| PATCH | /users/:id | Update user | Admin |
| POST | /users/:id/reset-password | Reset password | Admin |
| POST | /users/:id/toggle-active | Activate/deactivate | Admin |
| GET | /reporting/dashboard | Summary stats | Admin |
| GET | /reporting/consumption | Dept consumption chart | Admin |
| GET | /reporting/stockout-risk | Stockout predictions | Admin |
| GET | /reporting/period-comparison | Month-over-month | Admin |
| GET | /flags | Feature flags | User |
| PATCH | /flags/:key | Toggle flag | Admin |

---

## Security features

- Passwords hashed with **bcrypt** (12 rounds) — never stored as plaintext
- **JWT access tokens** expire in 15 minutes
- **Refresh tokens** stored as SHA-256 hashes, expire in 7 days
- Refresh token delivered via **httpOnly cookie** — not accessible to JavaScript
- **Rate limiting** — 500 req/15min globally, 20 req/15min on auth endpoints
- **Helmet.js** sets security headers on every response
- **CORS** restricted to configured origins only
- **Soft delete** on items — transaction history never lost
- **Optimistic locking** on stock issuance — prevents race conditions
- **Stock reservation** on request creation — prevents over-allocation
- Last admin cannot be demoted — prevents lockout

---

## Tech stack

| Layer | Technology | Why |
|---|---|---|
| Backend | Node.js + Express + TypeScript | Type safety catches bugs at compile time |
| ORM | Prisma | Type-safe queries, auto-migrations, clear schema |
| Database | PostgreSQL | ACID transactions, relational data, reliable |
| Auth | bcrypt + JWT + httpOnly cookies | Industry standard, secure by default |
| Frontend | React + TypeScript + Vite | Fast builds, component reuse, type safety |
| HTTP client | Axios + interceptors | Auto token refresh, typed responses |
| Deployment | Railway | Free tier, Postgres included, auto-deploy from GitHub |
