import mongoose from 'mongoose';

const shopSchema = new mongoose.Schema({
  shopName: { type: String, required: true, trim: true },
  ownerName: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  mobileNumber: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  trialStartedAt: { type: Date, required: true, default: Date.now },
  trialEndsAt: { type: Date, required: true },
}, { timestamps: true });

shopSchema.set('toJSON', { transform: (_doc, ret) => {
  ret.id = ret._id.toString();
  delete ret._id; delete ret.__v; delete ret.passwordHash;
  return ret;
} });

export const Shop = mongoose.model('Shop', shopSchema);
