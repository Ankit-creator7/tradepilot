import mongoose from 'mongoose';

const tradeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    tradeKey: {
      type: String,
      required: true,
      unique: true,
      index: true, // hash(userId + instrumentKey + firstEntryExecutionId)
    },
    status: {
      type: String,
      required: true,
      enum: ['PLANNED', 'OPEN', 'CLOSED', 'EXPIRED'],
      default: 'OPEN',
      index: true,
    },
    symbol: {
      type: String,
      required: true,
      index: true,
    },
    rawSymbol: {
      type: String,
      required: true,
    },
    exchange: {
      type: String,
      required: true,
      enum: ['NSE', 'BSE', 'NFO', 'BFO', 'MCX'],
    },
    segment: {
      type: String,
      required: true,
      enum: ['EQ', 'FUT', 'CE', 'PE'],
    },
    expiry: {
      type: Date,
      default: null,
    },
    strike: {
      type: Number, // In paise
      default: null,
    },
    direction: {
      type: String,
      required: true,
      enum: ['LONG', 'SHORT'],
    },
    entryExecutions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Execution',
      },
    ],
    exitExecutions: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Execution',
      },
    ],
    entryQty: {
      type: Number,
      required: true,
      default: 0,
    },
    exitQty: {
      type: Number,
      required: true,
      default: 0,
    },
    openQty: {
      type: Number,
      required: true,
      default: 0,
    },
    avgEntryPaise: {
      type: Number,
      default: 0, // Display only
    },
    avgExitPaise: {
      type: Number,
      default: null, // Display only
    },
    grossPnlPaise: {
      type: Number,
      default: 0, // Sum of lot matches
    },
    chargesPaise: {
      type: Number,
      default: 0, // Brokerage + STT + Txn + GST
    },
    chargesBreakdown: {
      brokeragePaise: { type: Number, default: 0 },
      sttPaise: { type: Number, default: 0 },
      exchangeTxnPaise: { type: Number, default: 0 },
      sebiPaise: { type: Number, default: 0 },
      stampDutyPaise: { type: Number, default: 0 },
      gstPaise: { type: Number, default: 0 },
    },
    netPnlPaise: {
      type: Number,
      default: 0, // grossPnlPaise - chargesPaise
    },
    strategyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Strategy',
      default: null,
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    notes: {
      type: String,
      default: '',
    },
    tradePlan: {
      type: String, // What was my plan / thesis to enter this trade
      default: '',
    },
    plannedEntryPaise: {
      type: Number, // Planned entry price in paise
      default: null,
    },
    stopLossPaise: {
      type: Number, // Planned stop loss in paise
      default: null,
    },
    targetPaise: {
      type: Number, // Planned target in paise
      default: null,
    },
    isManual: {
      type: Boolean, // True if manually entered/planned
      default: false,
    },
    enteredAt: {
      type: Date,
      required: true,
      index: true,
    },
    exitedAt: {
      type: Date,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

// Query index for user trade history
tradeSchema.index({ userId: 1, enteredAt: -1, status: 1 });

const Trade = mongoose.models.Trade || mongoose.model('Trade', tradeSchema);

export default Trade;
