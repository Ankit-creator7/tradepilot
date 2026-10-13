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
  if (mongoose.connection.readyState >= 1) {
    return;
  }

  try {
    // 1. Try configured URI (local MongoDB service or MongoDB Atlas)
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 2000 });
    if (config.nodeEnv !== 'test') {
      console.log(`MongoDB Connected: ${mongoose.connection.host}`);
    }
  } catch (err) {
    if (config.nodeEnv !== 'production') {
      console.log(`Local MongoDB service not detected. Starting persistent local embedded engine...`);
      try {
        const { MongoMemoryServer } = await import('mongodb-memory-server');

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
        return;
      } catch (memoryErr) {
        console.error('Failed to start persistent embedded database:', memoryErr);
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