import mongoose from 'mongoose';
import { config } from './env.js';

/**
 * Connect to MongoDB using mongoose.
 * In test mode or when already connected, this is a no-op.
 */
export async function connectDB() {
  if (mongoose.connection.readyState >= 1) {
    return;
  }

  try {
    const conn = await mongoose.connect(config.mongoUri);
    if (config.nodeEnv !== 'test') {
      console.log(`MongoDB Connected: ${conn.connection.host}`);
    }
  } catch (err) {
    console.error(`MongoDB connection error: ${err.message}`);
    if (config.nodeEnv !== 'test') {
      process.exit(1);
    }
    throw err;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
