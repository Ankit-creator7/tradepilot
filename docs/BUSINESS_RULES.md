# TradePilot Business Rules

> This document is the single source of truth for all trade-matching, charges,
> and P&L logic. Every service in `server/src/services/` must implement these
> rules exactly. AI features may only **explain** results computed by these rules;
> they must never compute P&L independently.

---

## 0. Scope

### 0.1 In Scope (v1)

- **F&O only:** Futures and Options on NSE (NFO segment).
- Broker report imports: **Groww** (Order history XLSX / F&O P&L report) and Zerodha tradebook.
- FIFO position-walk matching with lot-level P&L.
- Versioned Indian charges engine (STT, exchange txn, SEBI, stamp duty, GST).
- Trade journal with notes, screenshots, strategy tagging.
- Behavioral analytics computed from trade data.
- AI assistant that explains deterministic results (never computes P&L).

### 0.2 Out of Scope (v1)

- **Equity delivery and intraday** — different charge structure, adds complexity,
  not needed for the F&O journal use case. Add after v1 if needed.
- Multi-chart workspace / charting application.
- Stock/trade candidate scanner.
- Live market data streaming.
- Automated order placement.
- Mobile app.

---

## 1. Core Data Model

### 1.1 Execution (a single fill from the broker)

| Field            | Type      | Notes                                                    |
|------------------|-----------|----------------------------------------------------------|
| `_id`            | ObjectId  | Mongo auto-generated                                     |
| `userId`         | ObjectId  | Owner reference                                          |
| `broker`         | String    | `"groww"` or `"zerodha"`. Extensible to others.          |
| `orderId`        | String    | Broker's order ID (for dedup + brokerage grouping)       |
| `tradeId`        | String?   | Broker trade ID (if provided). Optional for order-level reports like Groww. |
| `dedupHash`      | String    | `hash(userId + broker + orderId + (tradeId || executedAt + side + quantity + priceInPaise))` |
| `symbol`         | String    | Underlying symbol, e.g. `"NIFTY"`, `"BANKNIFTY"`        |
| `rawSymbol`      | String    | Original symbol from report before parsing (e.g. `"NIFTY2560523500CE"`) |
| `exchange`       | String    | `"NFO"` for v1. (`"NSE"`, `"BSE"`, `"BFO"`, `"MCX"` reserved) |
| `segment`        | String    | `"FUT"`, `"CE"`, `"PE"`                                 |
| `expiry`         | Date      | Required for all F&O. Stored as UTC midnight.            |
| `strike`         | Integer?  | In paise. null for futures, required for options.        |
| `side`           | String    | `"BUY"` or `"SELL"`                                      |
| `quantity`       | Integer   | Always positive                                          |
| `priceInPaise`   | Integer   | Execution price × 100                                    |
| `executedAt`     | Date      | **Stored in UTC.** Parsed from broker timestamp in IST.  |
| `importBatchId`  | String    | UUID of the import, for dedup and rollback               |
| `rawRow`         | Object    | Original row as key-value pairs                          |
| `createdAt`      | Date      | When this record was created                             |

### 1.2 Lot Match (a single FIFO pairing)

This is the atomic unit of P&L. Every closed quantity produces one lot match.

| Field              | Type       | Notes                                               |
|--------------------|------------|------------------------------------------------------|
| `_id`              | ObjectId   |                                                      |
| `tradeId`          | ObjectId   | Parent trade                                         |
| `entryExecutionId` | ObjectId   | The entry fill                                       |
| `exitExecutionId`  | ObjectId   | The exit fill                                        |
| `quantity`         | Integer    | Matched quantity for this lot                        |
| `entryPriceInPaise`| Integer    | Price from the entry execution                       |
| `exitPriceInPaise` | Integer    | Price from the exit execution                        |
| `direction`        | String     | `"LONG"` or `"SHORT"`                                |
| `grossPnlPaise`    | Integer    | Exact P&L for this lot (no rounding error)           |
| `exitedAt`         | Date       | Timestamp of exit execution (for daily P&L bucketing)|

**Why lot matches exist:** Computing P&L as `(avgExit − avgEntry) × qty` uses
rounded averages, and the rounding error multiplies by quantity. Lot matches
compute P&L per pairing before summing, so the total is exact. They also fix
daily P&L bucketing: a trade closed over two days puts each lot's P&L on the
correct exit date.

### 1.3 Trade (a matched position lifecycle)

| Field              | Type       | Notes                                               |
|--------------------|------------|------------------------------------------------------|
| `_id`              | ObjectId   |                                                      |
| `userId`           | ObjectId   |                                                      |
| `tradeKey`         | String     | Deterministic identity (see §4.5). Indexed unique per user. |
| `status`           | String     | `"OPEN"`, `"CLOSED"`, `"PARTIAL"`                    |
| `symbol`           | String     | Same as execution                                    |
| `exchange`         | String     |                                                      |
| `segment`          | String     |                                                      |
| `expiry`           | Date       |                                                      |
| `strike`           | Integer?   |                                                      |
| `direction`        | String     | `"LONG"` or `"SHORT"` (set by position walk, §4.2)  |
| `entryExecutions`  | ObjectId[] | References to entry fills                            |
| `exitExecutions`   | ObjectId[] | References to exit fills                             |
| `lotMatches`       | ObjectId[] | References to LotMatch documents                     |
| `entryQty`         | Integer    | Sum of entry fill quantities                         |
| `exitQty`          | Integer    | Sum of exit fill quantities                          |
| `avgEntryPaise`    | Integer    | **Display only.** Weighted avg, rounded.             |
| `avgExitPaise`     | Integer?   | **Display only.** null if OPEN.                      |
| `grossPnlPaise`    | Integer?   | **Sum of lotMatch.grossPnlPaise.** null if OPEN.     |
| `chargesPaise`     | Integer    | Total charges in paise                               |
| `netPnlPaise`      | Integer?   | grossPnl − charges. null if OPEN.                    |
| `strategyId`       | ObjectId?  | Optional link to strategy                            |
| `tags`             | String[]   | User-defined tags                                    |
| `notes`            | String     |                                                      |
| `enteredAt`        | Date       | Earliest entry execution timestamp                   |
| `exitedAt`         | Date?      | Latest exit execution timestamp                      |
| `createdAt`        | Date       |                                                      |
| `updatedAt`        | Date       |                                                      |

---

## 2. Money Representation

**All monetary values are stored as integers in paise** (1 rupee = 100 paise).

- Input: `₹1250.75` → stored as `125075`
- Display: `125075` → format as `₹1,250.75`
- Arithmetic: integer addition/subtraction/multiplication only
- Division (for averages): use `roundHalfAwayFromZero()` (see §2.1)

**Why:** JavaScript's floating-point arithmetic produces errors like
`0.1 + 0.2 = 0.30000000000000004`. Financial calculations must be exact.

### 2.1 Rounding Rule: Half Away From Zero

`Math.round()` is asymmetric: `Math.round(-2.5) === -2` but `Math.round(2.5) === 3`.
This means losses and profits round differently.

**Use this function everywhere instead:**

```js
function roundHalfAwayFromZero(n) {
  return Math.sign(n) * Math.round(Math.abs(n));
}
```

- `roundHalfAwayFromZero(2.5)` → `3`
- `roundHalfAwayFromZero(-2.5)` → `-3`
- `roundHalfAwayFromZero(2.4)` → `2`
- `roundHalfAwayFromZero(-2.4)` → `-2`

This function lives in `server/src/services/utils/rounding.js` and is the
**only** rounding function used in the codebase.

### 2.2 Charge-Specific Rounding

Different charges have different rounding granularity (see §5). Some round to
the nearest rupee (100 paise), some to the nearest paise. The rounding
granularity is defined per charge type in the rate config.

---

## 3. Timezone Rules

### 3.1 Storage

All timestamps are stored in **UTC** in MongoDB.

### 3.2 Trading Day Definition

A "trading day" is defined in **Asia/Kolkata (IST, UTC+05:30)**.
- Day boundary: midnight IST (18:30 UTC previous day).
- A trade executed at 23:15 IST on Monday belongs to Monday, not Tuesday.
- Daily P&L, daily review, and all date-based aggregations use IST day boundaries.

### 3.3 Import Parsing

Broker CSVs contain dates/times in IST. The importer:
1. Parses `trade_date` and `trade_time` as IST.
2. Converts to UTC for storage.
3. Never assumes the server's local timezone.

---

## 4. Trade Matching Rules

### 4.1 Instrument key
userId + symbol + exchange + segment + expiry + strike

### 4.2 Algorithm (position walk)
1. Group executions by instrument key. Sort by executedAt, then tradeId.
2. Walk the fills, tracking signed net position (BUY +qty, SELL −qty).
3. Position 0 → non-zero opens a trade. Direction follows the sign (LONG/SHORT).
4. Fills in the trade's direction are entries. Opposite fills are exits, matched FIFO
   against open entry lots. Each match is stored as a lot match
   `{entryExecId, exitExecId, qty, grossPnlPaise, exitedAt}`.
5. Position returning to 0 closes the trade.
6. A fill that crosses zero is split: one part closes the trade, the remainder opens
   a new trade in the opposite direction.
7. Open option positions past expiry get a system-generated expiry execution
   (flagged source: "system") for review.

### 4.3 Trade identity and re-matching
- trade key = `hash(userId + instrument key + first entry executionId)`
- When executions are imported, re-walk the affected instrument keys from all stored
  executions and UPSERT trades by trade key. Never delete trades, so strategyId, tags,
  notes and journal links survive.

### 4.4 P&L source
- Trade gross P&L = sum of its lot matches. Daily P&L = lot matches grouped by
  exitedAt in Asia/Kolkata. Averages are for display only.

---

## 5. Charges Calculation (Indian F&O Markets)

### 5.1 Versioned Rate Table

Rates change across regulatory periods. The engine selects the applicable rate set based on `executionDate >= effectiveFrom`:

| Effective From | Instrument | Side | STT Rate | STT Rounding |
|----------------|------------|------|----------|--------------|
| **2026-04-01** | Futures    | SELL | 0.05% of turnover | Nearest rupee (100 paise) |
| **2026-04-01** | Options    | SELL | 0.15% of premium  | Nearest rupee (100 paise) |
| **2024-04-01** | Futures    | SELL | 0.02% of turnover | Nearest rupee (100 paise) |
| **2024-04-01** | Options    | SELL | 0.10% of premium  | Nearest rupee (100 paise) |

*(Note: STT rounds to the nearest rupee; verify against a contract note. Other charges like exchange txn, SEBI, and stamp duty will be added with versioned rates once confirmed).*

### 5.2 Charge Calculation Rules
- **Brokerage:** Charged per `orderId` (e.g., Zerodha ₹20 per executed order, not per fill).
- **Other charges:** Computed per execution fill (turnover-based STT, exchange txn, SEBI, stamp duty, GST).

### 5.3 Charge Breakdown (per orderId & execution)
- Brokerage per `orderId`, other charges per execution.
- Sum total charges at the trade level from all its executions and attributed order brokerage.

### 5.4 Brokerage: Per Order, Not Per Fill

Zerodha charges ₹20 (or 0.03% for futures, whichever is lower) per **executed
order**, not per fill. A single order filled in 3 parts is charged ₹20 total,
not ₹60.

**Implementation:**
1. Group executions by `orderId`.
2. Compute brokerage once per `orderId`.
3. Distribute the brokerage across fills in that order proportionally by
   `(fill.quantity / order.totalQuantity)` for charge-per-lot calculations,
   or simply assign the full brokerage to the first fill and zero to the rest.

The simpler approach (full charge on first fill) is acceptable since we sum
charges at the trade level anyway.

### 5.5 Calculation (per execution)

```
turnover = quantity × priceInPaise                              (in paise)

// Brokerage: computed per orderId group (see §5.4)
brokerage = min(2000, percentRate × turnover / 100)             → round to nearest paise

// STT: only on applicable side
if side matches sttSide:
    stt = sttRate × turnover / 100                              → round to nearest RUPEE (100 paise)
else:
    stt = 0

// Exchange transaction charges
exchangeTxn = exchangeRate × turnover / 100                     → round per TODO rule

// SEBI charges
sebiCharges = sebiRate × turnover / 100                         → round per TODO rule

// Stamp duty: buy side only
if side === "BUY":
    stampDuty = stampRate × turnover / 100                       → round per TODO rule
else:
    stampDuty = 0

// GST: 18% on brokerage + exchange txn + SEBI
gst = 18% × (brokerage + exchangeTxn + sebiCharges)            → round per TODO rule

totalCharges = brokerage + stt + exchangeTxn + sebiCharges + stampDuty + gst
```

### 5.6 Per-Trade Charges

```
trade.chargesPaise = sum(charges for each execution in the trade)
```

### 5.7 Validation Against Contract Notes

Before Phase 3 is marked complete, the charges engine must be validated:
1. Take a real Zerodha contract note.
2. Compute charges for each order using our engine.
3. Compare each charge component against the contract note line by line.
4. Document any discrepancies and fix the engine or rate config.
5. Repeat for at least 3 contract notes from different dates.

---

## 6. P&L Calculation

### 6.1 Gross P&L (from lot matches, not averages)

**Trade-level:**
```
trade.grossPnlPaise = sum(lotMatch.grossPnlPaise)
```

Each lot match P&L is computed per §4.3. No rounding error accumulates.

### 6.2 Net P&L

```
trade.netPnlPaise = trade.grossPnlPaise − trade.chargesPaise
```

### 6.3 Open Position P&L

Open positions do NOT have a realized P&L. We may show **unrealized P&L** using
a last-traded price, but this is always labeled separately and never mixed with
realized numbers.

### 6.4 Daily P&L (from lot matches, not trades)

Daily P&L is the sum of lot-match P&L for lots exited on that **IST calendar day**:

```
dailyPnl(date) = sum(lotMatch.grossPnlPaise
                     where lotMatch.exitedAt falls on `date` in IST)
                 − sum(charges for executions on that date)
```

This fixes the bug where a trade closed over two days puts all P&L on the last
day. Each lot's P&L goes to the day its exit fill occurred.

---

## 7. Broker Report Import Rules (CSV / XLSX)

### 7.1 Idempotency & Deduplication

Every import creates a unique `importBatchId` (UUID v4). Each execution calculates a `dedupHash`:
- **When `tradeId` is present:** `dedupHash = hash(userId + broker + orderId + tradeId)`
- **When `tradeId` is absent (e.g. Groww order-level report):**
  `dedupHash = hash(userId + broker + orderId + executedAt + side + quantity + priceInPaise)`

Before inserting:
1. Check for existing executions with the same `dedupHash`.
2. If an exact duplicate exists → **skip** silently.
3. If a partial match exists (same `orderId`, conflicting fields) → **flag for review**.

### 7.2 Groww Report Ingestion (XLSX)

- **File format:** XLSX.
- **Parser engine:** Use `exceljs` (do NOT use npm `xlsx`/SheetJS due to unmaintained releases and known CVEs).
- **Two candidate reports:**
  1. **Order history XLSX:** `Profile → Reports → Transaction report → Order history`. Likely order-level with average executed price and no `tradeId`. Uses the fallback `dedupHash`.
  2. **F&O P&L report:** `Reports → F&O P&L dashboard`. Shows order-level breakdowns and potentially matched trades and charges.
- **Inspection required:** Inspect the column layout of both real files before finalizing the parser schema.

### 7.3 Zerodha Tradebook Format (CSV)

> **TODO:** Verified against real tradebook CSV export.
> Contract details are encoded in the `symbol` string (e.g. `"NIFTY2560523500CE"`).

Expected columns:
```
trade_id, order_id, symbol, exchange, segment, trade_type,
quantity, price, trade_date, trade_time, order_execution_time
```

### 7.4 Parser Architecture

Each broker gets a dedicated parser under `services/importers/`:
- `services/importers/growwParser.js` (using `exceljs`)
- `services/importers/zerodhaParser.js` (using streaming CSV parser)

The parser:
1. Validates file extension and header row.
2. Extracts F&O contract details (underlying, expiry, strike, segment) from symbol strings or columns.
3. Normalizes prices into integer paise and timestamps into UTC.
4. Computes `dedupHash`.
5. Returns `{ valid: Execution[], skipped: DuplicateInfo[], errors: ParseError[] }`.

### 7.4 Validation

- `quantity` must be > 0.
- `price` must be > 0.
- `side` must be `"BUY"` or `"SELL"`.
- F&O executions must have a valid `expiry` date (parsed from symbol).
- Options must have a `strike` and `segment` of `"CE"` or `"PE"`.
- `orderId` and `tradeId` must be non-empty.

---

## 8. Strategy Model

| Field          | Type       | Notes                                    |
|----------------|------------|------------------------------------------|
| `_id`          | ObjectId   |                                          |
| `userId`       | ObjectId   |                                          |
| `name`         | String     | e.g. "Breakout Long", "Straddle Sell"    |
| `description`  | String     |                                          |
| `entryRules`   | String     | Free-text or structured                  |
| `exitRules`    | String     |                                          |
| `stopLossRules`| String     |                                          |
| `tags`         | String[]   |                                          |
| `createdAt`    | Date       |                                          |
| `updatedAt`    | Date       |                                          |

### 8.1 Strategy Performance (computed, not stored)

Aggregated from trades linked via `strategyId`:
- **Win rate:** closed trades with netPnlPaise > 0 / total closed trades
- **Average win:** mean netPnlPaise of winning trades
- **Average loss:** mean netPnlPaise of losing trades
- **Expectancy:** (winRate × avgWin) + ((1 − winRate) × avgLoss)
- **Max drawdown:** largest peak-to-trough decline in cumulative P&L
- **Avg holding time:** mean(exitedAt − enteredAt) across closed trades
- **Profit factor:** sum(wins) / abs(sum(losses))

---

## 9. Journal Entry Model

| Field          | Type       | Notes                                    |
|----------------|------------|------------------------------------------|
| `_id`          | ObjectId   |                                          |
| `userId`       | ObjectId   |                                          |
| `tradeId`      | ObjectId?  | Link to a specific trade                 |
| `date`         | Date       | Journal date (IST calendar day)          |
| `type`         | String     | `"PRE_TRADE"`, `"POST_TRADE"`, `"DAILY_REVIEW"` |
| `thesis`       | String     | Original trade idea / setup              |
| `review`       | String     | Post-trade analysis                      |
| `emotions`     | String     | How the trader felt                      |
| `mistakes`     | String[]   | Self-identified errors                   |
| `screenshots`  | String[]   | File paths / URLs                        |
| `aiExtracted`  | Object?    | Structured fields from AI parsing        |
| `createdAt`    | Date       |                                          |
| `updatedAt`    | Date       |                                          |

---

## 10. Behavioral Analytics (Phase 5)

These are computed from trade data, never from AI guesses:

| Metric                  | Formula                                                       |
|-------------------------|---------------------------------------------------------------|
| Revenge trading         | Loss followed by a new entry within 15 min                    |
| Overtrading days        | Days (IST) with > 2× average trade count                     |
| Expiry-day performance  | P&L on trades entered/exited on expiry day                    |
| Time-of-day edge        | P&L grouped by hour of entry (IST)                            |
| Position-size drift     | Std dev of position sizes over rolling window                 |
| Rule violations         | Trades without strategyId or without pre-trade journal entry  |
| Win streak / loss streak| Max consecutive wins/losses                                   |
| Recovery after drawdown | Avg trades to recover from a loss > X                         |

---

## 11. AI Integration Rules

1. **AI reads, never writes P&L.** The AI layer calls validated query functions
   (e.g., `getPerformance(strategyId, dateRange)`) and explains the returned numbers.

2. **Tool-calling pattern:** The LLM selects from predefined tools:
   - `get_trades({ filters, dateRange })`
   - `get_performance_summary({ strategyId?, dateRange })`
   - `get_behavioral_metrics({ metric, dateRange })`
   - `get_journal_entries({ tradeId?, dateRange })`

3. **Voice/text note parsing:** AI extracts structured fields from free text,
   returns a draft, and the user confirms before saving.

4. **Weekly review:** Deterministic analytics feed the LLM, which writes
   a natural-language summary. The numbers come from the analytics engine.

5. **No buy/sell signals.** The AI never recommends entering or exiting a trade.

---

## 12. Validation Rules Summary

| Rule                                        | Error if violated                     |
|---------------------------------------------|---------------------------------------|
| Execution price ≤ 0                         | Reject import row                     |
| Execution quantity ≤ 0                       | Reject import row                     |
| F&O execution missing expiry (unparseable)  | Reject import row                     |
| Option execution missing strike/type        | Reject import row                     |
| Position goes negative unexpectedly         | Flag for manual review                |
| Duplicate orderId + tradeId                 | Skip silently                         |
| Partial match (same orderId, diff fields)   | Flag for manual review                |
| Trade without strategy after Phase 5        | Show as "untagged" in analytics       |
| Journal entry references non-existent trade | Reject save                           |
| Charges don't match contract note ±₹1      | Flag for investigation                |

---

## 13. Open Questions / TODOs

- [ ] Inspect Groww Order History XLSX export columns and granularity (§7.2)
- [ ] Inspect Groww F&O P&L dashboard report for pre-matched trades and charge breakdowns (§7.2)
- [ ] Get a real Zerodha tradebook CSV and document exact column headers (§7.3)
- [ ] Parse Zerodha F&O symbol format with test cases (§7.3)
- [ ] Verify exchange transaction charge rate from a contract note (§5.2)
- [ ] Verify SEBI charge rate and rounding from a contract note (§5.2)
- [ ] Verify stamp duty rate and rounding from a contract note (§5.2)
- [ ] Verify GST rounding from a contract note (§5.2)
- [ ] Document how brokers report expired/exercised options (§4.2)
- [ ] Verify STT rounding rule: nearest rupee per contract note (§5.1)
- [ ] Add pre-April-2026 charge rates verified from old contract notes (§5.1)

---

## 14. Multi-Leg Options Strategy Detection (Phase 7)

### 14.1 Grouping & Time Window Rules
1. Only option legs (`CE` / `PE`) sharing the same `userId`, `symbol`, and `exchange` with non-null `strike`, `expiry`, and equal leg `quantity` are eligible.
2. Legs are paired when entered within `entryWindowMinutes` (default `10` minutes), or on the exact same date (`00:00:00.000Z`) for date-only broker exports.
3. Cross-expiry spreads (`CALENDAR_SPREAD`, `DIAGONAL_SPREAD`) are only matched when legs carry intraday timestamps within the entry window.

### 14.2 Supported Strategy Classifications
- **4-Leg Defined-Risk Combos (same expiry):**
  - `IRON_CONDOR`: `LONG PE < SHORT PE < SHORT CE < LONG CE`
  - `IRON_BUTTERFLY`: `LONG PE < SHORT PE == SHORT CE < LONG CE`
  - `REVERSE_IRON_CONDOR` / `REVERSE_IRON_BUTTERFLY`: inverted outer short wings with long inner body
- **2-Leg Same-Expiry Combos:**
  - `LONG_STRADDLE` / `SHORT_STRADDLE`: `CE` + `PE`, same direction, equal strike
  - `LONG_STRANGLE` / `SHORT_STRANGLE`: `CE` + `PE`, same direction, distinct strikes
  - `BULL_CALL_SPREAD` / `BEAR_CALL_SPREAD` / `BULL_PUT_SPREAD` / `BEAR_PUT_SPREAD`: same option segment, opposite directions, distinct strikes
  - `SYNTHETIC_LONG` / `SYNTHETIC_SHORT` / `RISK_REVERSAL`: `CE` + `PE`, opposite directions
- **2-Leg Cross-Expiry Combos:** `CALENDAR_SPREAD` (equal strike), `DIAGONAL_SPREAD` (distinct strikes)

### 14.3 Financial Aggregation (Integer Paise)
- `grossPnlPaise`, `chargesPaise`, and `netPnlPaise` are exact integer sums of the member legs.
- `netEntryPremiumPaise` sums entry cash flows (`+entry × qty` for `SHORT`, `-entry × qty` for `LONG`).
- Defined-risk `maxProfitPaise` and `maxLossPaise` are derived deterministically from `netEntryPremiumPaise` and strike wing widths (`wingWidthPaise × legQty`).
