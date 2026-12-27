import mongoose from 'mongoose';

const reminderLogSchema = new mongoose.Schema(
  {
    shopId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shop', required: true, index: true },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    customerName: { type: String, required: true },
    customerEmail: { type: String, default: '' },
    statementNumber: { type: String, required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    type: { type: String, enum: ['statement', 'receipt'], default: 'statement' },
    language: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
    amountDue: { type: Number, required: true, default: 0 },
    channel: {
      type: String,
      enum: ['email_auto', 'email_manual', 'pdf_download'],
      required: true,
    },
    status: {
      type: String,
      enum: ['sent', 'failed', 'skipped_no_email', 'downloaded'],
      required: true,
    },
    messageId: { type: String, default: null },
    errorMessage: { type: String, default: '' },
  },
  { timestamps: true }
);

reminderLogSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    ret.customerId = ret.customerId.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export const ReminderLog = mongoose.model('ReminderLog', reminderLogSchema);
