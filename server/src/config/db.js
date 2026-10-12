import mongoose from 'mongoose';
import { config } from './env.js';

let mongodInstance = null;

/**
 * Connect to MongoDB using mongoose.
 * If local MongoDB is not running or available, falls back automatically
 * to MongoMemoryServer in development so the app runs out-of-the-box!
 */
export async function connectDB() {
  if (mongoose.connection.readyState >= 1) {
    return;
  }

  try {
    // 1. Try configured URI (e.g., local MongoDB or MongoDB Atlas)
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 2500 });
    if (config.nodeEnv !== 'test') {
      console.log(`MongoDB Connected: ${mongoose.connection.host}`);
    }
  } catch (err) {
    if (config.nodeEnv !== 'production') {
      console.log(`Local MongoDB not detected (${err.message}). Starting in-memory MongoDB engine...`);
      try {
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        mongodInstance = await MongoMemoryServer.create();
        const uri = mongodInstance.getUri();
        await mongoose.connect(uri);
        console.log(`In-memory MongoDB Connected: ${uri}`);
        return;
      } catch (memoryErr) {
        console.error('Failed to start in-memory MongoDB:', memoryErr);
      }
    }

    console.error(`MongoDB connection error: ${err.message}`);
    throw err;
  }
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongodInstance) {
    await mongodInstance.stop();
  }
}
