import mongoose from 'mongoose';

const multiLegGroupSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    groupKey: {
      type: String,
      required: true,
      unique: true,
      index: true, // Deterministic SHA-256 hash of sorted leg tradeKeys
    },
    strategyType: {
      type: String,
      required: true,
      enum: [
        'LONG_STRADDLE',
        'SHORT_STRADDLE',
        'LONG_STRANGLE',
        'SHORT_STRANGLE',
        'BULL_CALL_SPREAD',
        'BEAR_CALL_SPREAD',
        'BULL_PUT_SPREAD',
        'BEAR_PUT_SPREAD',
        'IRON_CONDOR',
        'REVERSE_IRON_CONDOR',
        'IRON_BUTTERFLY',
        'REVERSE_IRON_BUTTERFLY',
        'SYNTHETIC_LONG',
        'SYNTHETIC_SHORT',
        'RISK_REVERSAL',
        'CALENDAR_SPREAD',
        'DIAGONAL_SPREAD',
      ],
      index: true,
    },
    strategyLabel: {
      type: String,
      required: true, // Human-readable e.g. "Iron Condor"
    },
    category: {
      type: String,
      required: true,
      enum: ['VOLATILITY', 'DIRECTIONAL_SPREAD', 'DEFINED_RISK', 'SYNTHETIC', 'TIME_SPREAD'],
    },
    bias: {
      type: String,
      required: true,
      enum: ['BULLISH', 'BEARISH', 'NEUTRAL', 'VOLATILITY_LONG', 'VOLATILITY_SHORT'],
    },
    symbol: {
      type: String,
      required: true,
      index: true,
    },
    exchange: {
      type: String,
      required: true,
      enum: ['NSE', 'BSE', 'NFO', 'BFO', 'MCX'],
    },
    expiry: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: ['PLANNED', 'OPEN', 'CLOSED'],
      default: 'OPEN',
    },
    tradeIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Trade',
      },
    ],
    legs: [
      {
        tradeId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Trade',
        },
        rawSymbol: String,
        segment: String,
        direction: String,
        strike: Number,
        expiry: Date,
        quantity: Number,
        avgEntryPaise: Number,
        avgExitPaise: Number,
        grossPnlPaise: Number,
        chargesPaise: Number,
        netPnlPaise: Number,
        status: String,
      },
    ],
    legCount: {
      type: Number,
      required: true,
    },
    totalQuantity: {
      type: Number,
      required: true,
    },
    netEntryPremiumPaise: {
      type: Number,
      default: 0, // Positive = net credit received, Negative = net debit paid
    },
    grossPnlPaise: {
      type: Number,
      default: 0,
    },
    chargesPaise: {
      type: Number,
      default: 0,
    },
    netPnlPaise: {
      type: Number,
      default: 0,
    },
    maxProfitPaise: {
      type: Number,
      default: null,
    },
    maxLossPaise: {
      type: Number,
      default: null,
    },
    detectionConfidence: {
      type: String,
      enum: ['HIGH', 'MEDIUM'],
      default: 'HIGH',
    },
    notes: {
      type: String,
      default: '',
    },
    enteredAt: {
      type: Date,
      required: true,
      index: true,
    },
    exitedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

multiLegGroupSchema.index({ userId: 1, enteredAt: -1 });

const MultiLegGroup =
  mongoose.models.MultiLegGroup || mongoose.model('MultiLegGroup', multiLegGroupSchema);

export default MultiLegGroup;
