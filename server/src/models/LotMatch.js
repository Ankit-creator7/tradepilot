import mongoose from 'mongoose';

const lotMatchSchema = new mongoose.Schema(
  {
    tradeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Trade',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    entryExecutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Execution',
      required: true,
    },
    exitExecutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Execution',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    entryPriceInPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    exitPriceInPaise: {
      type: Number,
      required: true,
      min: 0,
    },
    direction: {
      type: String,
      required: true,
      enum: ['LONG', 'SHORT'],
    },
    grossPnlPaise: {
      type: Number,
      required: true, // Exact: (exitPrice - entryPrice) * qty for LONG
    },
    exitedAt: {
      type: Date,
      required: true,
      index: true, // For daily P&L grouping in IST
    },
  },
  {
    timestamps: true,
  },
);

const LotMatch =
  mongoose.models.LotMatch || mongoose.model('LotMatch', lotMatchSchema);

export default LotMatch;
