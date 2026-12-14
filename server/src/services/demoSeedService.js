import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import User from '../models/User.js';
import Strategy from '../models/Strategy.js';
import Trade from '../models/Trade.js';
import { config } from '../config/env.js';
import { importExecutionsService } from './executionImportService.js';
import { matchUserExecutionsService } from './matchingService.js';
import { syncUserMultiLegGroupsService } from './multiLegService.js';
import { calculateExecutionCharges } from './charges/chargesEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function computePairCharges(segment, direction, qty, entryPaise, exitPaise, enteredAt, exitedAt) {
  const isLong = direction === 'LONG';
  const buyCharges = calculateExecutionCharges({
    segment,
    side: isLong ? 'BUY' : 'SELL',
    quantity: qty,
    priceInPaise: entryPaise,
    executedAt: enteredAt,
    includeBrokerage: true,
  });
  const sellCharges = calculateExecutionCharges({
    segment,
    side: isLong ? 'SELL' : 'BUY',
    quantity: qty,
    priceInPaise: exitPaise,
    executedAt: exitedAt,
    includeBrokerage: true,
  });

  const chargesBreakdown = {
    brokeragePaise: buyCharges.brokeragePaise + sellCharges.brokeragePaise,
    sttPaise: buyCharges.sttPaise + sellCharges.sttPaise,
    exchangeTxnPaise: buyCharges.exchangeTxnPaise + sellCharges.exchangeTxnPaise,
    sebiPaise: buyCharges.sebiPaise + sellCharges.sebiPaise,
    stampDutyPaise: buyCharges.stampDutyPaise + sellCharges.stampDutyPaise,
    gstPaise: buyCharges.gstPaise + sellCharges.gstPaise,
  };

  const chargesPaise =
    chargesBreakdown.brokeragePaise +
    chargesBreakdown.sttPaise +
    chargesBreakdown.exchangeTxnPaise +
    chargesBreakdown.sebiPaise +
    chargesBreakdown.stampDutyPaise +
    chargesBreakdown.gstPaise;

  return { chargesPaise, chargesBreakdown };
}

function makeSyntheticClosedTrade({
  userId,
  keySuffix,
  symbol,
  rawSymbol,
  segment,
  strikePaise,
  expiry,
  direction,
  qty,
  entryPaise,
  exitPaise,
  stopLossPaise = null,
  targetPaise = null,
  enteredAt,
  exitedAt,
  strategyId = null,
  tags = [],
  tradePlan = '',
  notes = '',
}) {
  const grossPnlPaise =
    direction === 'LONG' ? (exitPaise - entryPaise) * qty : (entryPaise - exitPaise) * qty;
  const { chargesPaise, chargesBreakdown } = computePairCharges(
    segment,
    direction,
    qty,
    entryPaise,
    exitPaise,
    enteredAt,
    exitedAt,
  );

  return {
    userId,
    tradeKey: `demo_seed_${userId}_${keySuffix}`,
    status: 'CLOSED',
    symbol,
    rawSymbol,
    exchange: 'NFO',
    segment,
    expiry,
    strike: strikePaise,
    direction,
    entryQty: qty,
    exitQty: qty,
    openQty: 0,
    avgEntryPaise: entryPaise,
    avgExitPaise: exitPaise,
    grossPnlPaise,
    chargesPaise,
    chargesBreakdown,
    netPnlPaise: grossPnlPaise - chargesPaise,
    strategyId,
    tags,
    tradePlan,
    notes,
    plannedEntryPaise: entryPaise,
    stopLossPaise,
    targetPaise,
    isManual: true,
    enteredAt,
    exitedAt,
  };
}

/**
 * Ensures the synthetic demo user account exists and is populated with
 * sample broker executions, multi-leg strategies, behavioral examples, and plans.
 * Safe to invoke repeatedly (idempotent).
 */
export async function seedDemoAccount({ forceReseed = false } = {}) {
  const email = config.demoEmail.trim().toLowerCase();
  let user = await User.findOne({ email });

  if (!user) {
    const passwordHash = await User.hashPassword(config.demoPassword);
    user = await User.create({
      email,
      passwordHash,
      name: 'Arjun Mehta (Demo)',
      defaultBroker: 'groww',
    });
  }

  const existingTradesCount = await Trade.countDocuments({ userId: user._id });
  if (existingTradesCount > 0 && !forceReseed) {
    const multiLeg = await syncUserMultiLegGroupsService(user._id);
    return {
      user: user.toSafeObject(),
      alreadySeeded: true,
      tradesCount: existingTradesCount,
      multiLegDetectedCount: multiLeg.detectedCount,
    };
  }

  // 1. Seed Strategies
  const strategyDefs = [
    { name: 'Iron Condor Theta', description: 'Weekly expiry defined-risk range bound sell', color: '#0ea5e9' },
    { name: 'Short Straddle Decay', description: 'ATM straddle with 25% leg SL', color: '#f59e0b' },
    { name: 'ORB Momentum Breakout', description: '15-min opening range breakout', color: '#10b981' },
    { name: 'Bull Call Trend', description: 'Debit vertical spread on trend pullback', color: '#8b5cf6' },
  ];

  const strategyMap = new Map();
  for (const def of strategyDefs) {
    let strat = await Strategy.findOne({ userId: user._id, name: def.name });
    if (!strat) {
      strat = await Strategy.create({ userId: user._id, ...def });
    }
    strategyMap.set(def.name, strat._id);
  }

  // 2. Import synthetic Groww CSV sample executions (if present)
  const sampleCsvPath = path.resolve(__dirname, '../../../sample-data/groww-fno-pnl-sample.csv');
  if (fs.existsSync(sampleCsvPath)) {
    const csvContent = fs.readFileSync(sampleCsvPath, 'utf-8');
    await importExecutionsService({
      userId: user._id,
      broker: 'groww',
      fileContent: csvContent,
      filename: 'groww-fno-pnl-sample.csv',
    });
    await matchUserExecutionsService(user._id);
  }

  // 3. Seed synthetic multi-leg & behavioral showcase trades
  const expApr16 = new Date('2026-04-16T00:00:00.000Z');
  const expApr23 = new Date('2026-04-23T00:00:00.000Z');
  const expApr30 = new Date('2026-04-30T00:00:00.000Z');

  const icStrategyId = strategyMap.get('Iron Condor Theta');
  const straddleStrategyId = strategyMap.get('Short Straddle Decay');
  const spreadStrategyId = strategyMap.get('Bull Call Trend');
  const orbStrategyId = strategyMap.get('ORB Momentum Breakout');

  const syntheticTrades = [
    // Iron Condor (4 legs on NIFTY, CLOSED win)
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'ic_lp',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 16 APR 26 24000 Put',
      segment: 'PE',
      strikePaise: 2400000,
      expiry: expApr16,
      direction: 'LONG',
      qty: 75,
      entryPaise: 4200,
      exitPaise: 1400,
      enteredAt: new Date('2026-04-15T03:50:00.000Z'), // 09:20 IST
      exitedAt: new Date('2026-04-15T09:30:00.000Z'), // 15:00 IST
      strategyId: icStrategyId,
      tags: ['Followed Plan'],
      tradePlan: 'Iron Condor outer put protection wing below 24100 support.',
      notes: 'Hedge leg closed cleanly with range intact.',
    }),
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'ic_sp',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 16 APR 26 24200 Put',
      segment: 'PE',
      strikePaise: 2420000,
      expiry: expApr16,
      direction: 'SHORT',
      qty: 75,
      entryPaise: 9800,
      exitPaise: 2600,
      enteredAt: new Date('2026-04-15T03:50:10.000Z'),
      exitedAt: new Date('2026-04-15T09:30:10.000Z'),
      strategyId: icStrategyId,
      tags: ['Followed Plan', 'Stop Loss Respected'],
      tradePlan: 'Short 24200 PE inside expected weekly range.',
      notes: 'Steady theta decay throughout afternoon session.',
    }),
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'ic_sc',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 16 APR 26 24800 Call',
      segment: 'CE',
      strikePaise: 2480000,
      expiry: expApr16,
      direction: 'SHORT',
      qty: 75,
      entryPaise: 10200,
      exitPaise: 2900,
      enteredAt: new Date('2026-04-15T03:50:20.000Z'),
      exitedAt: new Date('2026-04-15T09:30:20.000Z'),
      strategyId: icStrategyId,
      tags: ['Followed Plan', 'Stop Loss Respected'],
      tradePlan: 'Short 24800 CE at heavy OI resistance.',
      notes: 'VIX cooled off, captured >70% of premium.',
    }),
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'ic_lc',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 16 APR 26 25000 Call',
      segment: 'CE',
      strikePaise: 2500000,
      expiry: expApr16,
      direction: 'LONG',
      qty: 75,
      entryPaise: 4600,
      exitPaise: 1500,
      enteredAt: new Date('2026-04-15T03:50:30.000Z'),
      exitedAt: new Date('2026-04-15T09:30:30.000Z'),
      strategyId: icStrategyId,
      tags: ['Followed Plan'],
      tradePlan: 'Iron Condor upper call wing for margin & tail cap.',
      notes: 'Defined risk execution without slippage.',
    }),

    // Short Straddle (BANKNIFTY 2 legs, CLOSED win)
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'straddle_ce',
      symbol: 'BANKNIFTY',
      rawSymbol: 'BANKNIFTY 23 APR 26 51500 Call',
      segment: 'CE',
      strikePaise: 5150000,
      expiry: expApr23,
      direction: 'SHORT',
      qty: 30,
      entryPaise: 32500,
      exitPaise: 19000,
      stopLossPaise: 41000,
      enteredAt: new Date('2026-04-20T04:00:00.000Z'), // 09:30 IST
      exitedAt: new Date('2026-04-20T09:15:00.000Z'), // 14:45 IST
      strategyId: straddleStrategyId,
      tags: ['Followed Plan', 'CPR Support/Resistance'],
      tradePlan: 'ATM Short Straddle after narrow initial balance inside CPR.',
      notes: 'Clean sideways compression day.',
    }),
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'straddle_pe',
      symbol: 'BANKNIFTY',
      rawSymbol: 'BANKNIFTY 23 APR 26 51500 Put',
      segment: 'PE',
      strikePaise: 5150000,
      expiry: expApr23,
      direction: 'SHORT',
      qty: 30,
      entryPaise: 31000,
      exitPaise: 22500,
      stopLossPaise: 39000,
      enteredAt: new Date('2026-04-20T04:00:15.000Z'),
      exitedAt: new Date('2026-04-20T09:15:15.000Z'),
      strategyId: straddleStrategyId,
      tags: ['Followed Plan', 'CPR Support/Resistance'],
      tradePlan: 'Put side of 51500 Short Straddle.',
      notes: 'Held both legs to 14:45 IST exit window.',
    }),

    // Bull Call Spread (NIFTY 2 legs, CLOSED win)
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'bcs_long',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 23 APR 26 24400 Call',
      segment: 'CE',
      strikePaise: 2440000,
      expiry: expApr23,
      direction: 'LONG',
      qty: 75,
      entryPaise: 18500,
      exitPaise: 27800,
      enteredAt: new Date('2026-04-21T04:45:00.000Z'), // 10:15 IST
      exitedAt: new Date('2026-04-21T08:15:00.000Z'), // 13:45 IST
      strategyId: spreadStrategyId,
      tags: ['Trend Continuation', 'Followed Plan'],
      tradePlan: 'Bull Call Spread on VWAP reclaim after higher-low confirmation.',
      notes: 'Booked near 24650 spot target.',
    }),
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'bcs_short',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 23 APR 26 24600 Call',
      segment: 'CE',
      strikePaise: 2460000,
      expiry: expApr23,
      direction: 'SHORT',
      qty: 75,
      entryPaise: 8800,
      exitPaise: 12400,
      enteredAt: new Date('2026-04-21T04:45:10.000Z'),
      exitedAt: new Date('2026-04-21T08:15:10.000Z'),
      strategyId: spreadStrategyId,
      tags: ['Trend Continuation', 'Followed Plan'],
      tradePlan: 'Short 24600 CE cap leg to reduce theta cost.',
      notes: 'Spread netted +₹57/unit before charges.',
    }),

    // Behavioral Showcase: Loss followed by a Revenge Trade & SL Breach (6 mins later)
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'orb_loss',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 30 APR 26 24500 Call',
      segment: 'CE',
      strikePaise: 2450000,
      expiry: expApr30,
      direction: 'LONG',
      qty: 75,
      entryPaise: 14200,
      exitPaise: 11800,
      stopLossPaise: 12000, // Exited slightly below SL (118 vs 120)
      targetPaise: 18500,
      enteredAt: new Date('2026-04-24T04:05:00.000Z'), // 09:35 IST
      exitedAt: new Date('2026-04-24T04:22:00.000Z'), // 09:52 IST
      strategyId: orbStrategyId,
      tags: ['Breakout Setup'],
      tradePlan: '15m ORB breakout long above 24520 spot.',
      notes: 'False breakout failed quickly; hesitated 2 pts on SL.',
    }),
    makeSyntheticClosedTrade({
      userId: user._id,
      keySuffix: 'revenge_trade',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 30 APR 26 24450 Put',
      segment: 'PE',
      strikePaise: 2445000,
      expiry: expApr30,
      direction: 'LONG',
      qty: 75,
      entryPaise: 13600,
      exitPaise: 10200,
      stopLossPaise: 11800, // Planned SL 118, actually exited at 102 -> SL violation
      targetPaise: 17000,
      enteredAt: new Date('2026-04-24T04:28:00.000Z'), // 6 mins after previous loss!
      exitedAt: new Date('2026-04-24T05:10:00.000Z'),
      strategyId: null,
      tags: ['Revenge Trade', 'FOMO Entry'],
      tradePlan: 'Flipped bearish immediately to make back morning ORB loss.',
      notes: 'Rushed in without confirmation and widened stop hoping for bounce.',
    }),

    // Pre-trade Plan (PLANNED)
    {
      userId: user._id,
      tradeKey: `demo_seed_${user._id}_planned_setup`,
      status: 'PLANNED',
      symbol: 'NIFTY',
      rawSymbol: 'NIFTY 30 APR 26 24700 Call',
      exchange: 'NFO',
      segment: 'CE',
      expiry: expApr30,
      strike: 2470000,
      direction: 'LONG',
      entryQty: 75,
      exitQty: 0,
      openQty: 75,
      avgEntryPaise: 11500,
      avgExitPaise: null,
      grossPnlPaise: 0,
      chargesPaise: 0,
      netPnlPaise: 0,
      strategyId: orbStrategyId,
      tags: ['Breakout Setup', 'Followed Plan'],
      tradePlan: 'Wait for clean 15m candle close above PDH 24720 with volume confirmation before entering.',
      notes: '',
      plannedEntryPaise: 11500,
      stopLossPaise: 9500,
      targetPaise: 15500,
      isManual: true,
      enteredAt: new Date('2026-04-27T03:45:00.000Z'),
      exitedAt: null,
    },
  ];

  for (const tradeData of syntheticTrades) {
    await Trade.findOneAndUpdate(
      { tradeKey: tradeData.tradeKey },
      { $setOnInsert: tradeData },
      { upsert: true, new: true },
    );
  }

  const multiLeg = await syncUserMultiLegGroupsService(user._id);
  const finalCount = await Trade.countDocuments({ userId: user._id });

  return {
    user: user.toSafeObject(),
    alreadySeeded: false,
    tradesCount: finalCount,
    multiLegDetectedCount: multiLeg.detectedCount,
  };
}
