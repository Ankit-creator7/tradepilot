# TradePilot

[![TradePilot CI](https://github.com/Ankit-creator7/tradepilot/actions/workflows/ci.yml/badge.svg)](https://github.com/Ankit-creator7/tradepilot/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?logo=vercel)](https://tradepilot-ashen.vercel.app)

**Live Demo:** [https://tradepilot-ashen.vercel.app](https://tradepilot-ashen.vercel.app) — Click **Launch Demo Workspace** to explore pre-loaded F&O trades, Iron Condors, and Behavioral Audits instantly.

A full-stack Indian F&O trading journal, statutory charges engine, multi-leg options strategy detector, and deterministic behavioral analytics workspace built with the MERN stack.

![TradePilot Dashboard](docs/screenshots/dashboard.png)

## Features

- **Trade Journal & Lifecycle** — Import Groww F&O CSV/Excel (`.csv` / `.xlsx`) reports or log `PLANNED`, `OPEN`, and `CLOSED` trades manually, inspect FIFO lot matches, filter across multi-criteria & natural-language queries, and explore daily P&L on a LeetCode-style calendar heatmap.
- **Indian F&O Charges Engine** — Integer-paise (`₹1 = 100 paise`) calculation using `roundHalfAwayFromZero` for versioned STT rules (`2024-04-01` & `2026-04-01`), brokerage caps, NSE/BSE transaction fees, SEBI turnover charges, stamp duty, and 18% GST.
- **Multi-Leg Options Strategy Detector** — Automatically recognizes and groups simultaneous option legs into **Iron Condors**, **Iron Butterflies**, **Long/Short Straddles**, **Long/Short Strangles**, **Bull/Bear Vertical Spreads**, **Synthetics**, and **Calendar/Diagonal Spreads**, tracking net credit/debit, max defined profit/risk, and combined net P&L.
- **Analytics & Behavioral Diagnostics** — Win rate, profit factor, expectancy, max drawdown, cumulative net equity curve, multi-timeframe P&L charts (Daily/Weekly/Monthly/Yearly), and strategy/tag performance breakdowns.
- **Deterministic Behavioral Audit & Query Engine** — Automated post-mortem audits (Executive Verdict, What Went Right, What Went Wrong, 3 Non-Negotiable Rules), revenge-trading & stop-loss breach detection, and natural-language querying grounded strictly in deterministic database queries.
- **Instant Demo Workspace** — One-click demo login (`demo@tradepilot.in` / `DemoTrader@2026`) pre-seeded with synthetic trades, multi-leg combos, and behavioral audit examples, plus Docker and Render deployment support.

## Architecture Overview

```mermaid
flowchart LR
  UI["React 19 + Vite + Tailwind v4<br/>(Recharts, Calendar Heatmap, Light/Dark)"] -->|/api HTTP + Cookies| API["Express 4 REST API<br/>(Helmet, Rate Limiter, Zod, Multer/ExcelJS)"]
  API --> Engine["Domain Engines<br/>(FIFO Matching, Charges Paise Engine,<br/>Multi-Leg Detector, Behavioral AI Tools)"]
  Engine --> DB[("MongoDB / Mongoose<br/>(Persistent .data/db dev fallback)")]
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React 19, Vite, Tailwind CSS v4, Recharts |
| Backend | Node.js (>= 20), Express 4, Zod, Multer |
| Database | MongoDB (Mongoose) with persistent local `mongodb-memory-server` dev fallback |
| Auth | JWT (HTTP-only cookie + Bearer fallback), `bcryptjs` |
| Testing | Vitest, Supertest |

## Getting Started

### Prerequisites

- Node.js >= 20
- MongoDB (local service or MongoDB Atlas; in development, TradePilot falls back automatically to a persistent embedded engine in `.data/db`)

### Local Development Setup

```bash
# Clone
git clone https://github.com/Ankit-creator7/tradepilot.git
cd tradepilot

# Install dependencies
npm run install:all

# Copy environment template (optional for local dev; defaults are configured)
cp .env.example server/.env

# Optional: pre-seed the synthetic demo account
npm run seed:demo

# Run backend (port 5000) and frontend (port 5175) in separate terminals
npm run dev:server
npm run dev:client
```

### Verify Locally

- **Frontend:** `http://localhost:5175` (auto-increments if occupied, e.g. `5176`)
- **API Health:** `http://localhost:5000/api/health`
- **Demo Account:** Click **Try Demo** on the home banner or **Try Instant Demo Account** on `/login` (`demo@tradepilot.in` / `DemoTrader@2026`).
- **Run Backend Tests:** `npm test`

## Production Deployment

Express serves the compiled React bundle from `client/dist` automatically when running standalone (`NODE_ENV=production`), or routes `/api/*` through `api/index.js` alongside static CDN hosting on Vercel.

### Option 1: Vercel (Serverless Express + Vite SPA)

1. Import **`Ankit-creator7/tradepilot`** in Vercel (`Framework Preset`: **Other**, Root Directory: `.` — configured automatically by [vercel.json](vercel.json)).
2. Add Environment Variables in Vercel Project Settings:
   - `MONGODB_URI` — MongoDB Atlas connection string (ensure Atlas Network Access allows `0.0.0.0/0`)
   - `JWT_SECRET` — random secret (`>= 16` characters, e.g. `openssl rand -hex 32`)
   - `COOKIE_SECURE` — `true`
   - `ENABLE_DEMO_LOGIN` — `true`
   - `CLIENT_ORIGIN` — optional custom domain URL (`https://<your-app>.vercel.app` system URLs are auto-allowed)
3. Deploy and verify `https://<your-app>.vercel.app/api/health` returns `"status": "ok"` and `"db": "connected"`.

### Option 2: Docker & Docker Compose

```bash
# Run multi-container stack (Node app + MongoDB 7) on http://localhost:5000
docker compose up --build

# Or build and run the standalone production container
docker build -t tradepilot .
docker run -p 5000:5000 \
  -e NODE_ENV=production \
  -e MONGODB_URI="mongodb+srv://<user>:<pass>@<cluster>/tradepilot" \
  -e JWT_SECRET="<strong-random-secret>" \
  -e CLIENT_ORIGIN="https://your-domain.com" \
  -e COOKIE_SECURE="true" \
  tradepilot
```

### Option 3: Render Blueprint

Use [render.yaml](render.yaml) to deploy as a single Node web service:
1. Connect the repository in Render (`Blueprint` or Web Service).
2. Set `MONGODB_URI` (e.g. MongoDB Atlas) and `CLIENT_ORIGIN` (`https://<your-app>.onrender.com`).
3. Render runs `npm --prefix client install && npm --prefix client run build && npm --prefix server install` and starts with `npm --prefix server start` (`GET /api/health` health check).

## Key API Endpoints

| Area | Endpoints |
|------|-----------|
| Health | `GET /api/health` |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/demo`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Executions | `GET /api/executions`, `POST /api/executions/import` |
| Trades | `GET /api/trades`, `GET /api/trades/:id`, `POST /api/trades`, `PATCH /api/trades/:id`, `DELETE /api/trades/:id`, `POST /api/trades/match` |
| Multi-Leg Combos | `GET /api/multi-leg`, `POST /api/multi-leg/detect`, `PATCH /api/multi-leg/:id` |
| Strategies & Analytics | `GET /api/strategies`, `POST /api/strategies`, `GET /api/analytics` |
| AI Coach | `POST /api/ai/review`, `POST /api/ai/query`, `GET /api/ai/behavioral` |

## Project Structure

```text
tradepilot/
├── .github/workflows/       # GitHub Actions CI (Vitest + Vite build)
├── api/                     # Vercel serverless Express entrypoint (api/index.js)
├── client/                  # React + Tailwind v4 + Recharts frontend
├── server/                  # Express API, models, services, and Vitest suite
│   └── src/
│       ├── config/          # Environment & MongoDB connection (with .data/db fallback)
│       ├── controllers/     # Auth handlers
│       ├── middleware/      # Error handler, rate limiter, JWT requireAuth
│       ├── models/          # User, Execution, LotMatch, Trade, Strategy, MultiLegGroup
│       ├── routes/          # API routes
│       ├── scripts/         # CLI utilities (seedDemo.js)
│       └── services/        # Importers, matching, charges, multi-leg, analytics, AI tools
├── docs/                    # BUSINESS_RULES.md, PROGRESS.md, and screenshots/
├── sample-data/             # Synthetic test CSVs (no real broker data)
├── Dockerfile               # Multi-stage production container
├── docker-compose.yml       # Local multi-container stack (App + MongoDB 7)
├── render.yaml              # Render deployment blueprint
├── vercel.json              # Vercel SPA + serverless Express routing
└── package.json             # Root build, start, dev, seed, and test scripts
```

## License

MIT
