# TradePilot Progress

## Rules
- Models, services (importers, matcher, charges, analytics, AI), and auth logic are core — reviewed carefully before merge.
- Scaffolding, config, UI styling/forms, charts from mock data, seeds, and deploy files are low-risk.
- Money is stored as **integer paise** (₹1 = 100 paise). No floating-point currency math.
- AI never calculates numbers — it only explains deterministically computed results.
- No real broker data in the repo, ever. Only synthetic CSVs in `sample-data/`.

## Phase Status
- [x] 0 — Foundation (scaffold, docs, env setup)
- [x] 1 — Auth + DB (user model, JWT, login/register)
- [x] 2 — CSV Import (broker report parsing, validation, idempotency)
- [x] 3 — Matching + Charges + P&L (fill matching, Indian charges engine, realized P&L)
- [x] 4 — Journal UI (trade list, notes, screenshots, filters)
- [x] 5 — Analytics (strategy-wise stats, behavioral metrics, charts)
- [x] 6 — AI Features (tool-calling, NL queries, weekly review)
- [x] 7 — Multi-leg Detection (stretch goal)
- [x] 8 — Deploy + README (production deploy, demo account, docs)

## Decisions Log
- 2026-10-12: Narrowed scope to F&O journal + analytics. Dropped charts/scanner as standalone features.
- 2026-10-12: Chose MERN stack (MongoDB, Express, React, Node.js).
- 2026-10-12: Money in integer paise to avoid floating-point errors.
- 2026-10-12: AI explains deterministic results, never computes P&L itself.
- 2026-10-13: Updated STT rates to 2026-04-01 rules (0.05% futures sell, 0.15% option premium sell, rounded to nearest rupee).
- 2026-10-13: Replaced first-fill matching with signed position-walk FIFO algorithm generating exact lot-matches.
- 2026-10-13: Introduced deterministic `tradeKey` to preserve journal notes across re-imports.
- 2026-10-13: Brokerage computed per orderId rather than per fill.
- 2026-10-13: Standardized commercial rounding (`roundHalfAwayFromZero`) and added LF gitattributes.
- 2026-10-13: Scoped v1 strictly to NSE F&O (NFO segment).
- 2026-10-13: Implemented Phase 1 Auth + DB with dual token transport (HTTP-only cookies & Bearer headers), bcryptjs hashing, User model, Zod validation, and React authentication pages.
- 2026-10-13: Position-walk matching with lot-match records; trades upserted by deterministic key.
- 2026-10-13: Charges rates versioned by effectiveFrom; STT rounds to the nearest rupee (verify against a contract note); brokerage per order.
- 2026-10-13: Groww export targets XLSX via exceljs; fallback dedup key hash(orderId + timestamp + side + qty + price) for order-level reports without tradeId.
- 2026-10-13: Phase 2 complete. Implemented Groww F&O P&L parser with Scrip decomposition, verified exact rupee match against user report (-₹1,136.25 P&L, ₹1,641.86 charges), added Execution Mongoose model with dedupHash, upload endpoint with multer, and React FileUploadModal with live ingestion table.
- 2026-10-13: Phase 3 complete. Implemented Trade & LotMatch models, signed position-walk FIFO matcher, versioned Indian F&O charges engine, persistent local database fallback (.data/db), and dashboard table with win/loss metrics and trade lifecycles.
- 2026-10-13: Phase 4 complete. Implemented Strategy model & routes (/api/strategies), PATCH /api/trades/:id for journal annotations, TradeDetailModal with psychology & rule badges, strategy setup creator, multiline thesis editor, and dashboard Win/Loss filters with notes indicators.
- 2026-10-13: Phase 5 complete. Implemented analytics engine (Profit Factor, Max Drawdown, Expectancy, Win Rate in integer paise), Recharts visual charts (Cumulative Net Equity Curve AreaChart, Multi-timeframe Realized P&L BarChart with Daily/Weekly/Monthly/Yearly granularity), manual trade & pre-trade planning creator (+ Log Trade) with PLANNED/OPEN/CLOSED lifecycles, exit price logging with exact versioned Indian regulatory charges & contract note breakdown, DELETE /api/trades/:id route, and senior SDE terminal UI overhaul with Plus Jakarta Sans and JetBrains Mono tabular figures.
- 2026-10-13: Phase 6 complete. Implemented deterministic AI tool-calling pattern (`get_performance_summary`, `get_trades`, `get_behavioral_metrics`, `generate_review_data`), behavioral analysis engine (revenge trading detection within 15min of losses, planned stop-loss discipline breaches, asymmetric win/loss holding times, overtrading days, win/loss streaks), automated post-mortem reviews (Executive Verdict, What Went Right, What Went Wrong, 3 Non-Negotiable Rules), natural language database query engine, and interactive frontend AI Journal Coach terminal tab.
- 2026-12-08: Phase 7 complete. Implemented `MultiLegGroup` model and deterministic multi-leg detection service (`multiLegService.js`) recognizing Iron Condors, Iron Butterflies (including reverse variants), Long/Short Straddles & Strangles, Bull/Bear Vertical Spreads, Synthetics, Risk Reversals, and Calendar/Diagonal Spreads with exact integer-paise aggregated P&L, net credit/debit, and defined-risk bounds. Added `/api/multi-leg` routes, automatic sync hooks on import/match/trade CRUD, AI Coach `get_multi_leg_strategies` tool, `MultiLegStrategies.jsx` tab, and journal combo badges.
- 2026-12-08: Phase 8 complete. Added single-origin production static client serving + Helmet CSP + graceful DB shutdown, `Dockerfile`, `.dockerignore`, `render.yaml`, root `package.json` scripts, idempotent synthetic demo seeding (`demoSeedService.js`, `npm run seed:demo`), `POST /api/auth/demo` with one-click demo buttons on login/dashboard, and updated `README.md` & `BUSINESS_RULES.md`.

## Last Handoff
- **Done:** All Phases 0–8 complete (Multi-leg Strategy Detection Engine, AI & UI integration, Production Deployment Config, Idempotent Synthetic Demo Workspace, Updated Documentation).
- **Next:** Optional v2 enhancements (Zerodha CSV parser, ExcelJS XLSX parser, contract-note charge verification against live Zerodha/Groww notes).
- **Blocked on:** None.
