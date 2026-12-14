import { connectDB, disconnectDB } from '../config/db.js';
import { seedDemoAccount } from '../services/demoSeedService.js';
import { config } from '../config/env.js';

async function main() {
  try {
    await connectDB();
    const forceReseed = process.argv.includes('--force');
    const result = await seedDemoAccount({ forceReseed });
    console.log('Demo workspace ready:');
    console.log(`  Email:    ${config.demoEmail}`);
    console.log(`  Password: ${config.demoPassword}`);
    console.log(`  Trades:   ${result.tradesCount}`);
    console.log(`  Combos:   ${result.multiLegDetectedCount}`);
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('Demo seed failed:', err);
    await disconnectDB();
    process.exit(1);
  }
}

main();
