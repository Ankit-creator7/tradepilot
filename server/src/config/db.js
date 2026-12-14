import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { config } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mongodInstance = null;

/**
 * Connect to MongoDB using mongoose.
 * 1. Checks if a live MongoDB instance / Atlas connection exists.
 * 2. If not running, starts an embedded MongoDB engine pointing to a PERSISTENT
 *    local directory (.data/db) so user accounts and imported trades survive server restarts.
 */
export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (globalThis.__tradepilotMongoPromise) {
    return globalThis.__tradepilotMongoPromise;
  }

  globalThis.__tradepilotMongoPromise = (async () => {
    try {
      // 1. Try configured URI (local MongoDB service or MongoDB Atlas)
      const timeoutMs = config.nodeEnv === 'production' ? 5000 : 2000;
      await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: timeoutMs });
      if (config.nodeEnv !== 'test') {
        console.log(`MongoDB Connected: ${mongoose.connection.host}`);
      }
      return mongoose.connection;
    } catch (err) {
      if (config.nodeEnv !== 'production' && !process.env.VERCEL) {
        console.log(`Local MongoDB service not detected. Starting persistent local embedded engine...`);
        try {
          const memPkg = 'mongodb-memory-server';
          const { MongoMemoryServer } = await import(/* @vite-ignore */ memPkg);

          // Persistent data directory in project root: .data/db
          const dbPath = path.resolve(__dirname, '../../../.data/db');
          if (!fs.existsSync(dbPath)) {
            fs.mkdirSync(dbPath, { recursive: true });
          }

          mongodInstance = await MongoMemoryServer.create({
            instance: {
              dbPath,
              storageEngine: 'wiredTiger',
            },
          });

          const uri = mongodInstance.getUri();
          await mongoose.connect(uri);
          console.log(`Persistent local database connected at: ${dbPath}`);
          return mongoose.connection;
        } catch (memoryErr) {
          console.error('Failed to start persistent embedded database:', memoryErr);
        }
      }

      console.error(`MongoDB connection error: ${err.message}`);
      throw err;
    }
  })();

  try {
    return await globalThis.__tradepilotMongoPromise;
  } catch (err) {
    globalThis.__tradepilotMongoPromise = null;
    throw err;
  }
}

export async function disconnectDB() {
  globalThis.__tradepilotMongoPromise = null;
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongodInstance) {
    await mongodInstance.stop();
  }
}