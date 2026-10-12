# TradePilot Progress

## Rules
- Models, services (importers, matcher, charges, analytics, AI), and auth logic are core — reviewed carefully before merge.
- Scaffolding, config, UI styling/forms, charts from mock data, seeds, and deploy files are low-risk.
- Money is stored as **integer paise** (₹1 = 100 paise). No floating-point currency math.
- AI never calculates numbers — it only explains deterministically computed results.
- No real broker data in the repo, ever. Only synthetic CSVs in `sample-data/`.

## Phase Status
- [x] 0 — Foundation (scaffold, docs, env setup)
- [ ] 1 — Auth + DB (user model, JWT, login/register)
- [ ] 2 — CSV Import (broker report parsing, validation, idempotency)
- [ ] 3 — Matching + Charges + P&L (fill matching, Indian charges engine, realized P&L)
- [ ] 4 — Journal UI (trade list, notes, screenshots, filters)
- [ ] 5 — Analytics (strategy-wise stats, behavioral metrics, charts)
- [ ] 6 — AI Features (tool-calling, NL queries, weekly review)
- [ ] 7 — Multi-leg Detection (stretch goal)
- [ ] 8 — Deploy + README (production deploy, demo account, docs)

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

## Last Handoff
- **Done:** Phase 0 — Repo scaffolded, BUSINESS_RULES.md thoroughly revised & verified, rounding utility implemented & tested.
- **Next:** Phase 1 — Auth + DB (User model, JWT auth, login/register routes and UI).
- **Blocked on:** Which broker to target for CSV import (Zerodha assumed default).
