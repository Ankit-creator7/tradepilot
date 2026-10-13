import mongoose from 'mongoose';

const strategySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    color: {
      type: String,
      default: '#10b981',
    },
  },
  {
    timestamps: true,
  },
);

const Strategy = mongoose.models.Strategy || mongoose.model('Strategy', strategySchema);

export default Strategy;
