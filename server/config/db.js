import mongoose from 'mongoose';

export async function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes('<username>') || uri.includes('<db_password>') || uri.includes('<password>')) {
    throw new Error(
      'MONGODB_URI still contains a placeholder (<db_password>). Replace <db_password> in .env with your real MongoDB Atlas database user password.'
    );
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    dbName: process.env.MONGODB_DB_NAME || 'udhaarease',
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`MongoDB connected: ${mongoose.connection.host}`);
}
