# TradePilot Business Rules

> This document is the single source of truth for all trade-matching, charges,
> and P&L logic. Every service in `server/src/services/` must implement these
> rules exactly. AI features may only **explain** results computed by these rules;
> they must never compute P&L independently.

---

## 1. Core Data Model

### 1.1 Execution (a single fill from the broker)

| Field            | Type      | Notes                                                    |
|------------------|-----------|----------------------------------------------------------|
| `_id`            | ObjectId  | Mongo auto-generated                                     |
| `userId`         | ObjectId  | Owner reference                                          |
| `broker`         | String    | `"zerodha"`, `"groww"`, `"upstox"`, `"angelone"`, etc.   |
| `orderId`        | String    | Broker's order ID (for dedup)                            |
| `tradeId`        | String    | Broker's trade ID (for dedup)                            |
| `symbol`         | String    | Underlying symbol, e.g. `"NIFTY"`, `"RELIANCE"`         |
| `exchange`       | String    | `"NSE"`, `"BSE"`, `"NFO"`, `"BFO"`, `"MCX"`             |
| `segment`        | String    | `"EQ"`, `"FUT"`, `"CE"`, `"PE"`                         |
| `expiry`         | Date?     | null for equity, required for F&O                        |
| `strike`         | Integer?  | In paise. null for equity/futures                        |
| `side`           | String    | `"BUY"` or `"SELL"`                                      |
| `quantity`       | Integer   | Always positive                                          |
| `priceInPaise`   | Integer   | Execution price × 100                                    |
| `executedAt`     | Date      | Timestamp of execution                                   |
| `importBatchId`  | String    | UUID of the import, for dedup and rollback               |
| `rawRow`         | Object    | Original CSV row as key-value pairs                      |
| `createdAt`      | Date      | When this record was created                             |

### 1.2 Trade (a matched position lifecycle)

| Field              | Type       | Notes                                               |
|--------------------|------------|------------------------------------------------------|
| `_id`              | ObjectId   |                                                      |
| `userId`           | ObjectId   |                                                      |
| `status`           | String     | `"OPEN"`, `"CLOSED"`, `"PARTIAL"`                    |
| `symbol`           | String     | Same as execution                                    |
| `exchange`         | String     |                                                      |
| `segment`          | String     |                                                      |
| `expiry`           | Date?      |                                                      |
| `strike`           | Integer?   |                                                      |
| `direction`        | String     | `"LONG"` or `"SHORT"`                                |
| `entryExecutions`  | ObjectId[] | References to entry fills                            |
| `exitExecutions`   | ObjectId[] | References to exit fills                             |
| `entryQty`         | Integer    | Sum of entry fill quantities                         |
| `exitQty`          | Integer    | Sum of exit fill quantities                          |
| `avgEntryPaise`    | Integer    | Weighted average entry price in paise                |
| `avgExitPaise`     | Integer?   | Weighted average exit price in paise (null if OPEN)  |
| `grossPnlPaise`    | Integer?   | null if OPEN                                         |
| `chargesPaise`     | Integer    | Total charges in paise                               |
| `netPnlPaise`      | Integer?   | grossPnl − charges (null if OPEN)                    |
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
- Division (for averages): use `Math.round()` after division to stay in integer paise

**Why:** JavaScript's floating-point arithmetic produces errors like `0.1 + 0.2 = 0.30000000000000004`. Financial calculations must be exact.

---

## 3. CSV Import Rules

### 3.1 Idempotency

Every import creates a unique `importBatchId` (UUID v4). Before inserting:

1. Check for existing executions with the same `userId` + `broker` + `orderId` + `tradeId`.
2. If an exact duplicate exists → **skip** silently.
3. If a partial match exists (same orderId, different fields) → **flag for review**.

### 3.2 Supported Broker Formats

Start with **Zerodha tradebook CSV**. Expected columns:

```
trade_id, order_id, symbol, exchange, segment, trade_type,
quantity, price, trade_date, trade_time, expiry_date, strike_price, option_type
```

Each broker gets its own parser in `services/importers/`. The parser:
1. Validates the CSV headers.
2. Maps broker-specific column names to our execution schema.
3. Converts prices to paise.
4. Returns `{ valid: Execution[], skipped: DuplicateInfo[], errors: ParseError[] }`.

### 3.3 Validation

- `quantity` must be > 0.
- `price` must be > 0.
- `side` must be `"BUY"` or `"SELL"`.
- F&O executions must have a valid `expiry` date.
- Options must have a `strike` and `segment` of `"CE"` or `"PE"`.

---

## 4. Trade Matching Rules

### 4.1 Matching Key

Executions belong to the same trade if they share:
`userId` + `symbol` + `exchange` + `segment` + `expiry` + `strike`

### 4.2 Algorithm (FIFO)

1. Group unmatched executions by matching key.
2. Within each group, sort by `executedAt` ascending.
3. Separate into BUY and SELL queues.
4. The first fill determines direction:
   - First fill is BUY → direction is `LONG` (BUYs are entries, SELLs are exits)
   - First fill is SELL → direction is `SHORT` (SELLs are entries, BUYs are exits)
5. Match entry fills against exit fills using FIFO:
   - Take the oldest unmatched entry and the oldest unmatched exit.
   - Match `min(entryRemaining, exitRemaining)` quantity.
   - Continue until one side is exhausted.
6. Result:
   - All entries and exits matched → `status: "CLOSED"`
   - Entries remain unmatched → `status: "OPEN"` (or `"PARTIAL"` if some exits matched)
   - Exits exceed entries → **error** (flag for review)

### 4.3 Weighted Average Price

```
avgEntryPaise = round(sum(qty_i × price_i) / sum(qty_i))
```

Same formula for exit. All intermediate math uses integers; round only at the final step.

### 4.4 Re-matching

When new executions are imported:
1. Find existing OPEN/PARTIAL trades with the same matching key.
2. Add new executions to the appropriate queue.
3. Re-run the FIFO matcher.
4. Update trade status, averages, and P&L.

---

## 5. Charges Calculation (Indian Markets)

### 5.1 Charge Components

| Charge         | Equity Delivery | Equity Intraday | Futures  | Options       |
|----------------|-----------------|-----------------|----------|---------------|
| Brokerage      | 0 (Zerodha)     | 0.03% or ₹20    | ₹20/order| ₹20/order     |
| STT            | 0.1% (both)     | 0.025% (sell)   | 0.02% (sell) | 0.1% (sell, on premium) |
| Exchange txn   | 0.00297%        | 0.00297%        | 0.00173% | 0.0495%       |
| SEBI charges   | ₹10/crore       | ₹10/crore       | ₹10/crore| ₹10/crore     |
| Stamp duty     | 0.015% (buy)    | 0.003% (buy)    | 0.002% (buy) | 0.003% (buy) |
| GST            | 18% on (brokerage + exchange txn + SEBI) | same | same | same |

> **Important:** These rates change. Store them in a config file (`services/charges/rateConfig.js`)
> so they can be updated without code changes. Include an `effectiveFrom` date on each rate set.

### 5.2 Calculation Order

```
turnover = quantity × priceInPaise (in paise)
brokerage = min(flatFee, percentFee × turnover)   → round to paise
stt = rate × turnover                              → round to paise
exchangeTxn = rate × turnover                      → round to paise
sebiCharges = rate × turnover                      → round to paise
stampDuty = rate × turnover                        → round to paise (buy side only)
gst = 18% × (brokerage + exchangeTxn + sebiCharges) → round to paise
totalCharges = brokerage + stt + exchangeTxn + sebiCharges + stampDuty + gst
```

### 5.3 Per-Trade Charges

Charges are computed per execution, then summed for the trade:
```
trade.chargesPaise = sum(charges for each entry execution) + sum(charges for each exit execution)
```

---

## 6. P&L Calculation

### 6.1 Gross P&L (closed trades)

**LONG trade:**
```
grossPnlPaise = (avgExitPaise − avgEntryPaise) × exitQty
```

**SHORT trade:**
```
grossPnlPaise = (avgEntryPaise − avgExitPaise) × exitQty
```

### 6.2 Net P&L

```
netPnlPaise = grossPnlPaise − chargesPaise
```

### 6.3 Open Position P&L

Open positions do NOT have a realized P&L. We may show **unrealized P&L** using
a last-traded price, but this is always labeled separately and never mixed with
realized numbers.

### 6.4 Daily P&L

Sum of `netPnlPaise` for all trades closed (exitedAt) on that calendar day.
Open positions are excluded from daily realized P&L.

---

## 7. Strategy Model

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

### 7.1 Strategy Performance (computed, not stored)

Aggregated from trades linked via `strategyId`:
- **Win rate:** closed trades with netPnlPaise > 0 / total closed trades
- **Average win:** mean netPnlPaise of winning trades
- **Average loss:** mean netPnlPaise of losing trades
- **Expectancy:** (winRate × avgWin) + ((1 − winRate) × avgLoss)
- **Max drawdown:** largest peak-to-trough decline in cumulative P&L
- **Avg holding time:** mean(exitedAt − enteredAt) across closed trades
- **Profit factor:** sum(wins) / abs(sum(losses))

---

## 8. Journal Entry Model

| Field          | Type       | Notes                                    |
|----------------|------------|------------------------------------------|
| `_id`          | ObjectId   |                                          |
| `userId`       | ObjectId   |                                          |
| `tradeId`      | ObjectId?  | Link to a specific trade                 |
| `date`         | Date       | Journal date                             |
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

## 9. Behavioral Analytics (Phase 5)

These are computed from trade data, never from AI guesses:

| Metric                  | Formula                                                       |
|-------------------------|---------------------------------------------------------------|
| Revenge trading         | Loss followed by a new entry within 15 min                    |
| Overtrading days        | Days with > 2× average trade count                           |
| Expiry-day performance  | P&L on trades entered/exited on expiry day                    |
| Time-of-day edge        | P&L grouped by hour of entry                                  |
| Position-size drift     | Std dev of position sizes over rolling window                 |
| Rule violations         | Trades without strategyId or without pre-trade journal entry  |
| Win streak / loss streak| Max consecutive wins/losses                                   |
| Recovery after drawdown | Avg trades to recover from a loss > X                         |

---

## 10. AI Integration Rules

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

## 11. Validation Rules Summary

| Rule                                        | Error if violated                     |
|---------------------------------------------|---------------------------------------|
| Execution price ≤ 0                         | Reject import row                     |
| Execution quantity ≤ 0                       | Reject import row                     |
| F&O execution missing expiry                | Reject import row                     |
| Option execution missing strike/type        | Reject import row                     |
| Exit quantity > entry quantity               | Flag for manual review                |
| Duplicate orderId + tradeId                 | Skip silently                         |
| Partial match (same orderId, diff fields)   | Flag for manual review                |
| Trade without strategy after Phase 5        | Show as "untagged" in analytics       |
| Journal entry references non-existent trade | Reject save                           |
