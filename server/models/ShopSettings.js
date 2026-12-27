import mongoose from 'mongoose';

const shopSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'default', unique: true },
    name: { type: String, required: true, trim: true, default: 'UdhaarEase Store' },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    upiId: { type: String, trim: true, default: '' },
    defaultLanguage: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
  },
  { timestamps: true }
);

export const ShopSettings = mongoose.model('ShopSettings', shopSettingsSchema);
