import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    type: { type: String, enum: ['udhaar', 'payment'], required: true },
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: String, required: true }, // YYYY-MM-DD
    dueDate: { type: String, default: null }, // YYYY-MM-DD (defaults to +30 days for udhaar)
    note: { type: String, trim: true, default: '' },
    source: { type: String, enum: ['manual', 'voice'], default: 'manual' },
  },
  { timestamps: true }
);

transactionSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    ret.customerId = ret.customerId.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export const Transaction = mongoose.model('Transaction', transactionSchema);
