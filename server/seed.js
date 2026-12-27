import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { Customer } from './models/Customer.js';
import { ShopSettings } from './models/ShopSettings.js';
import { DEFAULT_SHOP_SETTINGS, INITIAL_CUSTOMERS } from './initialData.js';

async function seed() {
  await connectDB();

  // Ensure default shop settings exist
  await ShopSettings.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: DEFAULT_SHOP_SETTINGS },
    { upsert: true, new: true }
  );

  // Seed the four required customers idempotently with zero initial balances
  let createdCount = 0;
  for (const cust of INITIAL_CUSTOMERS) {
    const exists = await Customer.findOne({ name: cust.name });
    if (!exists) {
      await Customer.create(cust);
      createdCount += 1;
    }
  }

  console.log(
    `Seed complete. Added ${createdCount} new customer(s). Total customers: ${await Customer.countDocuments()}`
  );
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
