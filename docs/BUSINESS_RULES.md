# TradePilot Business Rules

> This document is the single source of truth for all trade-matching, charges,
> and P&L logic. Every service in `server/src/services/` must implement these
> rules exactly. AI features may only **explain** results computed by these rules;
> they must never compute P&L independently.

---

## 0. Scope

### 0.1 In Scope (v1)

- **F&O only:** Futures and Options on NSE (NFO segment).
- Zerodha tradebook CSV import.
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
- Multi-broker support beyond Zerodha (architecture supports it, but only
  Zerodha parser is built and tested in v1).
- Mobile app.

---

## 1. Core Data Model

### 1.1 Execution (a single fill from the broker)

| Field            | Type      | Notes                                                    |
|------------------|-----------|----------------------------------------------------------|
| `_id`            | ObjectId  | Mongo auto-generated                                     |
| `userId`         | ObjectId  | Owner reference                                          |
| `broker`         | String    | `"zerodha"` (v1). Extensible to others later.            |
| `orderId`        | String    | Broker's order ID (for dedup + brokerage grouping)       |
| `tradeId`        | String    | Broker's trade ID (for dedup)                            |
| `symbol`         | String    | Underlying symbol, e.g. `"NIFTY"`, `"BANKNIFTY"`        |
| `rawSymbol`      | String    | Original symbol from CSV before parsing (e.g. `"NIFTY2560523500CE"`) |
| `exchange`       | String    | `"NFO"` for v1. (`"NSE"`, `"BSE"`, `"BFO"`, `"MCX"` reserved) |
| `segment`        | String    | `"FUT"`, `"CE"`, `"PE"`                                 |
| `expiry`         | Date      | Required for all F&O. Stored as UTC midnight.            |
| `strike`         | Integer?  | In paise. null for futures, required for options.        |
| `side`           | String    | `"BUY"` or `"SELL"`                                      |
| `quantity`       | Integer   | Always positive                                          |
| `priceInPaise`   | Integer   | Execution price × 100                                    |
| `executedAt`     | Date      | **Stored in UTC.** Parsed from broker's trade_date + trade_time in IST. |
| `importBatchId`  | String    | UUID of the import, for dedup and rollback               |
| `rawRow`         | Object    | Original CSV row as key-value pairs                      |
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

### 4.1 Matching Key

Executions belong to the same **position stream** if they share:
`userId` + `symbol` + `exchange` + `segment` + `expiry` + `strike`

### 4.2 Algorithm: Position Walk (replaces "first fill determines direction")

The old algorithm ("first fill determines direction") breaks when a trader
closes a long and opens a short in the same instrument on the same day.
A position walk handles this correctly.

**Algorithm:**

1. Group all executions (matched and unmatched) by matching key.
2. Sort by `executedAt` ascending, then by `side` (`BUY` before `SELL`
   if same timestamp, to be deterministic).
3. Walk through fills maintaining a running signed position:
   - BUY +qty, SELL −qty.
   - `runningPosition` starts at 0.

4. For each fill:
   ```
   previousPosition = runningPosition
   if fill.side === "BUY":
       runningPosition += fill.quantity
   else:
       runningPosition -= fill.quantity
   ```

5. **Classify the fill:**
   - If `previousPosition >= 0` and fill is BUY → **opening long** (entry)
   - If `previousPosition > 0` and fill is SELL → **closing long** (exit),
     qty = `min(fill.quantity, previousPosition)`
   - If `previousPosition <= 0` and fill is SELL → **opening short** (entry)
   - If `previousPosition < 0` and fill is BUY → **closing short** (exit),
     qty = `min(fill.quantity, abs(previousPosition))`
   - If a fill **flips** the position (e.g., long 50, sell 80), it is **split**:
     50 closes the long, 30 opens a new short. This creates two lot records
     from one execution.

6. **Boundaries:** A trade starts when position moves away from zero, and ends
   when position returns to zero. Each zero-crossing starts a new trade.

7. **FIFO within a trade:** Within a single trade (one zero-to-zero cycle),
   match entry fills against exit fills in chronological order to produce
   lot matches (§1.2).

### 4.3 Lot Match P&L (exact, no rounding error)

For each lot match:

**LONG lot:**
```
grossPnlPaise = (exitPriceInPaise − entryPriceInPaise) × quantity
```

**SHORT lot:**
```
grossPnlPaise = (entryPriceInPaise − exitPriceInPaise) × quantity
```

No division, no rounding. Each lot P&L is exact.

**Trade-level P&L** is the sum of its lot matches:
```
trade.grossPnlPaise = sum(lotMatch.grossPnlPaise for each lot in trade)
```

### 4.4 Weighted Average Price (display only)

```
avgEntryPaise = roundHalfAwayFromZero(sum(qty_i × price_i) / sum(qty_i))
```

Same for exit. **These are for display/UI only.** P&L is never computed from
these averages.

### 4.5 Trade Identity (deterministic, preserves journal data)

Problem: if we rebuild trades on re-import, `_id` changes and all journal
entries, notes, tags, and strategyId are lost.

Solution: each trade has a `tradeKey` derived from its content:

```
tradeKey = hash(userId + symbol + exchange + segment + expiry + strike + sequenceNumber)
```

Where `sequenceNumber` is the Nth zero-to-zero cycle for this matching key
(1st trade = 1, 2nd trade = 2, etc.), determined by the position walk order.

On re-match:
1. Run the position walk on all executions for this matching key.
2. Compute `tradeKey` for each resulting trade.
3. If a trade with this `tradeKey` already exists → **update** its execution
   lists, lot matches, P&L and status. Preserve `strategyId`, `tags`, `notes`,
   and linked journal entries.
4. If no trade exists with this key → **create** a new trade.
5. If an existing trade's key is no longer produced by the walk → **flag for
   manual review** (don't delete — the user may have notes on it).

### 4.6 Expiry Without Exit

Options that expire worthless (or are exercised/assigned) don't have an exit
fill in the tradebook.

**Rule:** After expiry date passes, if a trade is still OPEN:
1. Mark status as `"EXPIRED"`.
2. Create a synthetic lot match with `exitPriceInPaise = 0` (for long options
   expiring worthless) or flag for manual entry (for short options, where
   assignment is possible).
3. The user can override the synthetic exit with actual settlement data.

> **TODO:** Verify how Zerodha reports expired/exercised options in the
> tradebook. They may appear as separate entries.

---

## 5. Charges Calculation (Indian F&O Markets)

### 5.1 Versioned Rate Config

Rates change. The rate config is an array of rate sets, each with an
`effectiveFrom` date. The engine selects the correct rate set based on the
execution date.

```
rateConfig = [
  { effectiveFrom: "2026-04-01", rates: { ... } },  // Current
  { effectiveFrom: "2024-04-01", rates: { ... } },  // Previous
  // ... older sets as needed
]
```

The engine picks `rateConfig.find(r => executionDate >= r.effectiveFrom)`,
sorted newest-first.

This config lives in `server/src/services/charges/rateConfig.js`.

### 5.2 Charge Components (effective 2026-04-01)

| Charge         | Futures                | Options                    | Rounding           |
|----------------|------------------------|----------------------------|---------------------|
| Brokerage      | ₹20/executed order     | ₹20/executed order         | To nearest paise    |
| STT            | 0.05% (sell side)      | 0.15% of premium (sell, on shorted options) | **Nearest rupee** (100 paise) |
| Exchange txn   | **TODO: verify from contract note** | **TODO: verify from contract note** | **TODO** |
| SEBI charges   | ₹10/crore              | ₹10/crore                  | **TODO**            |
| Stamp duty     | 0.002% (buy side)      | 0.003% (buy side)          | **TODO**            |
| GST            | 18% on (brokerage + exchange txn + SEBI charges) | same | **TODO**  |

> **IMPORTANT:** Exchange transaction charges, SEBI charges, stamp duty rates,
> and their rounding rules are marked TODO. Do NOT use rates from SEO
> "brokerage calculator" sites — they contradict each other and are often stale.
>
> **Authoritative sources only:**
> - Your own Zerodha contract note (Settings → Contract Notes in Console)
> - [Zerodha charges page](https://zerodha.com/charges)
> - [NSE circulars](https://www.nseindia.com/regulations/circulars)
>
> Fill in TODO rates by comparing against a real contract note before Phase 3
> is marked complete.

### 5.3 Previous Rate Set (before 2026-04-01)

| Charge         | Futures                | Options                    |
|----------------|------------------------|----------------------------|
| STT            | 0.02% (sell side)      | 0.1% of premium (sell)     |

Other charges: **TODO** — verify from a pre-April-2026 contract note.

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

## 7. CSV Import Rules

### 7.1 Idempotency

Every import creates a unique `importBatchId` (UUID v4). Before inserting:

1. Check for existing executions with the same `userId` + `broker` + `orderId` + `tradeId`.
2. If an exact duplicate exists → **skip** silently.
3. If a partial match exists (same orderId, different fields) → **flag for review**.

### 7.2 Zerodha Tradebook Format

> **TODO:** The exact column headers must be verified against a real Zerodha
> tradebook CSV export. The columns below are a best guess.
>
> **Known:** Zerodha does NOT have separate `expiry_date`, `strike_price`, or
> `option_type` columns. The F&O contract details are encoded in the `symbol`
> string (e.g., `"NIFTY2560523500CE"`). The importer must parse this string.

**Expected columns (to be verified):**

```
trade_id, order_id, symbol, exchange, segment, trade_type,
quantity, price, trade_date, trade_time, order_execution_time
```

**Symbol parsing for F&O:**

The importer must extract from the symbol string:
- Underlying name (e.g., `"NIFTY"`)
- Expiry date (encoded in the symbol)
- Strike price (for options)
- Option type: `"CE"` or `"PE"` (suffix for options)
- `"FUT"` suffix for futures

> **TODO:** Document the exact symbol format with examples after checking
> a real tradebook export. Common patterns:
> - Futures: `NIFTY26JUNFUT` or `NIFTY2662526500FUT`
> - Options: `NIFTY2560523500CE`

### 7.3 Parser Architecture

Each broker gets its own parser in `services/importers/`. The parser:
1. Validates the CSV headers.
2. Maps broker-specific column names to our execution schema.
3. Parses the symbol string to extract F&O details.
4. Converts prices to integer paise.
5. Converts IST timestamps to UTC.
6. Returns `{ valid: Execution[], skipped: DuplicateInfo[], errors: ParseError[] }`.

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

- [ ] Get a real Zerodha tradebook CSV and document exact column headers (§7.2)
- [ ] Parse Zerodha F&O symbol format with test cases (§7.2)
- [ ] Verify exchange transaction charge rate from a contract note (§5.2)
- [ ] Verify SEBI charge rate and rounding from a contract note (§5.2)
- [ ] Verify stamp duty rate and rounding from a contract note (§5.2)
- [ ] Verify GST rounding from a contract note (§5.2)
- [ ] Document how Zerodha reports expired/exercised options (§4.6)
- [ ] Verify STT rounding rule: nearest rupee per contract note (§5.2)
- [ ] Add pre-April-2026 charge rates verified from old contract notes (§5.3)
