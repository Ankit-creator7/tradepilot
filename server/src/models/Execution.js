import mongoose from 'mongoose';

const executionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    broker: {
      type: String,
      required: true,
      enum: ['groww', 'zerodha', 'upstox', 'angelone', 'dhan'],
      default: 'groww',
    },
    orderId: {
      type: String,
      required: true,
      index: true,
    },
    tradeId: {
      type: String,
      default: null,
    },
    dedupHash: {
      type: String,
      required: true,
      unique: true,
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
      default: 'NFO',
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
    side: {
      type: String,
      required: true,
      enum: ['BUY', 'SELL'],
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    priceInPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    valueInPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    executedAt: {
      type: Date,
      required: true,
      index: true,
    },
    importBatchId: {
      type: String,
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
  },
);

// Compound indexes for position stream lookups
executionSchema.index({
  userId: 1,
  symbol: 1,
  exchange: 1,
  segment: 1,
  expiry: 1,
  strike: 1,
  executedAt: 1,
});

const Execution =
  mongoose.models.Execution || mongoose.model('Execution', executionSchema);

export default Execution;
