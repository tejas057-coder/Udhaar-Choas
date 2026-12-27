import mongoose from 'mongoose';

const shopSettingsSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, unique: true, index: true },
    key: { type: String, default: 'default' },
    name: { type: String, required: true, trim: true, default: 'UdhaarEase Store' },
    phone: { type: String, trim: true, default: '' },
    address: { type: String, trim: true, default: '' },
    upiId: { type: String, trim: true, default: '' },
    defaultLanguage: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
  },
  { timestamps: true }
);

export const ShopSettings = mongoose.model('ShopSettings', shopSettingsSchema);
