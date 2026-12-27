import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { Customer } from './models/Customer.js';
import { Transaction } from './models/Transaction.js';
import { ReminderLog } from './models/ReminderLog.js';
import { ShopSettings } from './models/ShopSettings.js';
import { DEFAULT_SHOP_SETTINGS, INITIAL_CUSTOMERS } from './initialData.js';
import { localStore } from './localStore.js';
import {
  buildEmailSubject,
  isEmailConfigured,
  sendPaymentReminderEmail,
} from './services/emailService.js';
import {
  computeServerSummary,
  makeStatementNumber,
  startEmailReminderScheduler,
} from './services/reminderScheduler.js';
import { generateStatementPdfBuffer } from './utils/pdfStatement.js';

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

let useMongo = false;

app.use(
  cors({
    origin: [CLIENT_ORIGIN, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json());

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function addDaysISO(daysOffset, baseDateStr) {
  const base = baseDateStr ? new Date(`${baseDateStr}T12:00:00`) : new Date();
  base.setDate(base.getDate() + daysOffset);
  return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(
    base.getDate()
  ).padStart(2, '0')}`;
}

async function ensureSeeded() {
  if (!useMongo) {
    localStore.bootstrap();
    return;
  }
  await ShopSettings.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: DEFAULT_SHOP_SETTINGS },
    { upsert: true, new: true }
  );

  const count = await Customer.countDocuments();
  if (count === 0) {
    await Customer.insertMany(INITIAL_CUSTOMERS);
  }
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: useMongo ? 'mongodb_atlas' : 'local_json_fallback',
    emailConfigured: isEmailConfigured(),
    database: useMongo
      ? mongoose.connection.readyState === 1
        ? 'connected'
        : 'disconnected'
      : 'local_file_ready',
  });
});

// Bootstrap entire ledger state in one request
app.get('/api/bootstrap', async (_req, res, next) => {
  try {
    if (!useMongo) {
      return res.json({
        dbMode: 'local_json_fallback',
        emailConfigured: isEmailConfigured(),
        ...localStore.bootstrap(),
      });
    }
    await ensureSeeded();
    const [settings, customers, transactions, reminderHistory] = await Promise.all([
      ShopSettings.findOne({ key: 'default' }).lean(),
      Customer.find().sort({ createdAt: 1 }),
      Transaction.find().sort({ date: -1, createdAt: -1 }),
      ReminderLog.find().sort({ createdAt: 1 }),
    ]);

    res.json({
      dbMode: 'mongodb_atlas',
      emailConfigured: isEmailConfigured(),
      shopProfile: {
        name: settings?.name || DEFAULT_SHOP_SETTINGS.name,
        phone: settings?.phone || DEFAULT_SHOP_SETTINGS.phone,
        address: settings?.address || '',
        upiId: settings?.upiId || '',
        defaultLanguage: settings?.defaultLanguage || 'en',
      },
      customers: customers.map((c) => c.toJSON()),
      transactions: transactions.map((t) => t.toJSON()),
      reminderHistory: reminderHistory.map((r) => r.toJSON()),
    });
  } catch (err) {
    next(err);
  }
});

// Shop Settings
app.get('/api/settings', async (_req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.getSettings());
    }
    const settings = await ShopSettings.findOneAndUpdate(
      { key: 'default' },
      { $setOnInsert: DEFAULT_SHOP_SETTINGS },
      { upsert: true, new: true }
    );
    res.json({
      name: settings.name,
      phone: settings.phone,
      address: settings.address,
      upiId: settings.upiId,
      defaultLanguage: settings.defaultLanguage,
    });
  } catch (err) {
    next(err);
  }
});

app.put('/api/settings', async (req, res, next) => {
  try {
    const { name, phone = '', address = '', upiId = '', defaultLanguage = 'en' } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Shop name is required.' });
    }
    if (!useMongo) {
      return res.json(localStore.saveSettings({ name, phone, address, upiId, defaultLanguage }));
    }
    const settings = await ShopSettings.findOneAndUpdate(
      { key: 'default' },
      {
        $set: {
          name: String(name).trim(),
          phone: String(phone).trim(),
          address: String(address).trim(),
          upiId: String(upiId).trim(),
          defaultLanguage: ['en', 'hi', 'mr'].includes(defaultLanguage) ? defaultLanguage : 'en',
        },
      },
      { upsert: true, new: true }
    );
    res.json({
      name: settings.name,
      phone: settings.phone,
      address: settings.address,
      upiId: settings.upiId,
      defaultLanguage: settings.defaultLanguage,
    });
  } catch (err) {
    next(err);
  }
});

// Customers CRUD
app.get('/api/customers', async (_req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.listCustomers());
    }
    const customers = await Customer.find().sort({ createdAt: 1 });
    res.json(customers.map((c) => c.toJSON()));
  } catch (err) {
    next(err);
  }
});

app.post('/api/customers', async (req, res, next) => {
  try {
    const {
      name,
      phone = '',
      email = '',
      address = '',
      note = '',
      emailConsent = true,
    } = req.body;
    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Customer name must be at least 2 characters.' });
    }
    if (!useMongo) {
      return res
        .status(201)
        .json(localStore.createCustomer({ name, phone, email, address, note, emailConsent }));
    }
    const customer = await Customer.create({
      name: String(name).trim(),
      phone: String(phone).trim(),
      email: String(email).trim().toLowerCase(),
      address: String(address).trim(),
      note: String(note).trim(),
      emailConsent: Boolean(emailConsent),
    });
    res.status(201).json(customer.toJSON());
  } catch (err) {
    next(err);
  }
});

app.put('/api/customers/:id', async (req, res, next) => {
  try {
    const { name, phone = '', email = '', address = '', note = '' } = req.body;
    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Customer name must be at least 2 characters.' });
    }
    if (!useMongo) {
      const updated = localStore.updateCustomer(req.params.id, {
        name,
        phone,
        email,
        address,
        note,
      });
      if (!updated) return res.status(404).json({ error: 'Customer not found.' });
      return res.json(updated);
    }
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }
    const updated = await Customer.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          name: String(name).trim(),
          phone: String(phone).trim(),
          email: String(email).trim().toLowerCase(),
          address: String(address).trim(),
          note: String(note).trim(),
        },
      },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Customer not found.' });
    }
    res.json(updated.toJSON());
  } catch (err) {
    next(err);
  }
});

app.patch('/api/customers/:id/consent', async (req, res, next) => {
  try {
    const consentValue = Boolean(req.body.emailConsent);
    if (!useMongo) {
      const updated = localStore.updateConsent(req.params.id, consentValue);
      if (!updated) return res.status(404).json({ error: 'Customer not found.' });
      return res.json(updated);
    }
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }
    const updated = await Customer.findByIdAndUpdate(
      req.params.id,
      { $set: { emailConsent: consentValue } },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ error: 'Customer not found.' });
    }
    res.json(updated.toJSON());
  } catch (err) {
    next(err);
  }
});

app.delete('/api/customers/:id', async (req, res, next) => {
  try {
    if (!useMongo) {
      const ok = localStore.deleteCustomer(req.params.id);
      if (!ok) return res.status(404).json({ error: 'Customer not found.' });
      return res.json({ ok: true, id: req.params.id });
    }
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }
    const deleted = await Customer.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Customer not found.' });
    }
    await Promise.all([
      Transaction.deleteMany({ customerId: req.params.id }),
      ReminderLog.deleteMany({ customerId: req.params.id }),
    ]);
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Transactions CRUD
app.get('/api/transactions', async (_req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.listTransactions());
    }
    const txns = await Transaction.find().sort({ date: -1, createdAt: -1 });
    res.json(txns.map((t) => t.toJSON()));
  } catch (err) {
    next(err);
  }
});

app.post('/api/transactions', async (req, res, next) => {
  try {
    const {
      customerId,
      type,
      amount,
      date = todayISO(),
      dueDate = null,
      note = '',
      source = 'manual',
    } = req.body;

    if (!['udhaar', 'payment'].includes(type)) {
      return res.status(400).json({ error: 'Transaction type must be udhaar or payment.' });
    }
    const numAmount = Number(amount);
    if (!numAmount || Number.isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0.' });
    }

    if (!useMongo) {
      const txn = localStore.createTransaction({
        customerId,
        type,
        amount: numAmount,
        date,
        dueDate: type === 'udhaar' ? dueDate || addDaysISO(30, date) : null,
        note,
        source,
      });
      if (!txn) return res.status(404).json({ error: 'Customer not found.' });
      return res.status(201).json(txn);
    }

    if (!isValidObjectId(customerId)) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }
    const exists = await Customer.exists({ _id: customerId });
    if (!exists) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const txn = await Transaction.create({
      customerId,
      type,
      amount: Number(numAmount.toFixed(2)),
      date,
      dueDate: type === 'udhaar' ? dueDate || addDaysISO(30, date) : null,
      note: String(note).trim(),
      source: source === 'voice' ? 'voice' : 'manual',
    });
    res.status(201).json(txn.toJSON());
  } catch (err) {
    next(err);
  }
});

// Combined create customer + first transaction (for Voice Entry new customers)
app.post('/api/customers-with-transaction', async (req, res, next) => {
  try {
    const { customer: custPayload, transaction: txnPayload } = req.body;
    if (!custPayload?.name || String(custPayload.name).trim().length < 2) {
      return res.status(400).json({ error: 'Customer name must be at least 2 characters.' });
    }
    const numAmount = Number(txnPayload?.amount);
    if (!numAmount || Number.isNaN(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Transaction amount must be greater than 0.' });
    }

    const date = txnPayload.date || todayISO();
    const type = txnPayload.type === 'payment' ? 'payment' : 'udhaar';
    const dueDate = type === 'udhaar' ? txnPayload.dueDate || addDaysISO(30, date) : null;

    if (!useMongo) {
      const result = localStore.createCustomerWithTransaction(
        {
          name: custPayload.name,
          phone: custPayload.phone || '',
          address: custPayload.address || '',
          note: custPayload.note || 'Added via Voice Entry',
        },
        {
          type,
          amount: numAmount,
          date,
          dueDate,
          note: txnPayload.note || '',
          source: txnPayload.source === 'voice' ? 'voice' : 'manual',
        }
      );
      return res.status(201).json(result);
    }

    const customer = await Customer.create({
      name: String(custPayload.name).trim(),
      phone: String(custPayload.phone || '').trim(),
      email: String(custPayload.email || '').trim().toLowerCase(),
      address: String(custPayload.address || '').trim(),
      note: String(custPayload.note || 'Added via Voice Entry').trim(),
      emailConsent: true,
    });

    const transaction = await Transaction.create({
      customerId: customer._id,
      type,
      amount: Number(numAmount.toFixed(2)),
      date,
      dueDate,
      note: String(txnPayload.note || '').trim(),
      source: txnPayload.source === 'voice' ? 'voice' : 'manual',
    });

    res.status(201).json({
      customer: customer.toJSON(),
      transaction: transaction.toJSON(),
    });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/transactions/:id', async (req, res, next) => {
  try {
    if (!useMongo) {
      const ok = localStore.deleteTransaction(req.params.id);
      if (!ok) return res.status(404).json({ error: 'Transaction not found.' });
      return res.json({ ok: true, id: req.params.id });
    }
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid transaction ID.' });
    }
    const deleted = await Transaction.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Reminder History
app.get('/api/reminders', async (_req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.listReminders());
    }
    const logs = await ReminderLog.find().sort({ createdAt: 1 });
    res.json(logs.map((r) => r.toJSON()));
  } catch (err) {
    next(err);
  }
});

// Send Email Payment Reminder (manual trigger / testing)
app.post('/api/reminders/send-email', async (req, res, next) => {
  try {
    const {
      customerId,
      language = 'en',
      messageBody = '',
      statementNumber,
    } = req.body;

    const snapshot = await getSnapshotData();
    const customer = snapshot.customers.find((c) => c.id === customerId);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const custTxns = snapshot.transactions.filter((t) => t.customerId === customer.id);
    const summary = computeServerSummary(custTxns);
    if (summary.balance <= 0) {
      return res.status(400).json({ error: 'Customer account is settled — no reminder needed.' });
    }

    const stmtNo = statementNumber || makeStatementNumber(customer.id);
    const today = todayISO();

    if (!customer.email) {
      const skippedLog = await persistReminderLog({
        customerId: customer.id,
        customerName: customer.name,
        customerEmail: '',
        statementNumber: stmtNo,
        date: today,
        type: 'statement',
        language,
        amountDue: summary.balance,
        channel: 'email_manual',
        status: 'skipped_no_email',
        errorMessage: 'Customer does not have an email address saved.',
      });
      return res.status(400).json({
        error: 'Add a valid email address to this customer profile before sending an email reminder.',
        log: skippedLog,
      });
    }

    const pdfBuffer = generateStatementPdfBuffer({
      customer,
      transactions: custTxns,
      summary,
      shopProfile: snapshot.shopProfile,
      statementNumber: stmtNo,
    });

    const subject = buildEmailSubject({
      shopName: snapshot.shopProfile?.name,
      statementNumber: stmtNo,
      language,
    });

    const outcome = await sendPaymentReminderEmail({
      toEmail: customer.email,
      subject,
      bodyText: messageBody,
      shopName: snapshot.shopProfile?.name,
      statementNumber: stmtNo,
      pdfBuffer,
    });

    const log = await persistReminderLog({
      customerId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      statementNumber: stmtNo,
      date: today,
      type: 'statement',
      language,
      amountDue: summary.balance,
      channel: 'email_manual',
      status: outcome.ok ? 'sent' : 'failed',
      messageId: outcome.messageId || null,
      errorMessage: outcome.error || '',
    });

    if (!outcome.ok) {
      return res.status(502).json({
        error: outcome.error,
        code: outcome.code,
        log,
      });
    }

    res.status(201).json({ ok: true, log });
  } catch (err) {
    next(err);
  }
});

app.post('/api/reminders', async (req, res, next) => {
  try {
    const log = await persistReminderLog({
      ...req.body,
      date: req.body.date || todayISO(),
    });
    res.status(201).json(log);
  } catch (err) {
    next(err);
  }
});

async function getSnapshotData() {
  if (!useMongo) {
    return localStore.bootstrap();
  }
  const [settings, customers, transactions, reminderHistory] = await Promise.all([
    ShopSettings.findOne({ key: 'default' }).lean(),
    Customer.find().sort({ createdAt: 1 }),
    Transaction.find().sort({ date: -1, createdAt: -1 }),
    ReminderLog.find().sort({ createdAt: 1 }),
  ]);
  return {
    shopProfile: {
      name: settings?.name || DEFAULT_SHOP_SETTINGS.name,
      phone: settings?.phone || DEFAULT_SHOP_SETTINGS.phone,
      address: settings?.address || '',
      upiId: settings?.upiId || '',
      defaultLanguage: settings?.defaultLanguage || 'en',
    },
    customers: customers.map((c) => c.toJSON()),
    transactions: transactions.map((t) => t.toJSON()),
    reminderHistory: reminderHistory.map((r) => r.toJSON()),
  };
}

async function persistReminderLog(entry) {
  if (!useMongo) {
    return localStore.logReminder(entry);
  }
  const log = await ReminderLog.create({
    customerId: entry.customerId,
    customerName: String(entry.customerName || '').trim(),
    customerEmail: String(entry.customerEmail || '').trim(),
    statementNumber: String(entry.statementNumber || '').trim(),
    date: entry.date || todayISO(),
    type: entry.type || 'statement',
    language: entry.language || 'en',
    amountDue: Number(entry.amountDue) || 0,
    channel: entry.channel || 'email_manual',
    status: entry.status || 'sent',
    messageId: entry.messageId || null,
    errorMessage: entry.errorMessage || '',
  });
  if (
    (entry.channel === 'email_manual' || entry.channel === 'email_auto') &&
    entry.status === 'sent'
  ) {
    await Customer.findByIdAndUpdate(entry.customerId, {
      $set: { lastRemindedAt: entry.date || todayISO() },
    });
  }
  return log.toJSON();
}

// Reset ledger back to the 4 seeded customers with zero balances
app.post('/api/reset-ledger', async (_req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.resetLedger());
    }
    await Promise.all([
      Transaction.deleteMany({}),
      ReminderLog.deleteMany({}),
      Customer.deleteMany({}),
    ]);
    const customers = await Customer.insertMany(INITIAL_CUSTOMERS);
    const settings = await ShopSettings.findOneAndUpdate(
      { key: 'default' },
      { $setOnInsert: DEFAULT_SHOP_SETTINGS },
      { upsert: true, new: true }
    );
    res.json({
      shopProfile: {
        name: settings.name,
        phone: settings.phone,
        address: settings.address,
        upiId: settings.upiId,
        defaultLanguage: settings.defaultLanguage,
      },
      customers: customers.map((c) => c.toJSON()),
      transactions: [],
      reminderHistory: [],
    });
  } catch (err) {
    next(err);
  }
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error('API Error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

async function startServer() {
  try {
    await connectDB();
    useMongo = true;
    await ensureSeeded();
    console.log('Storage mode: MongoDB Atlas (Mongoose)');
  } catch (err) {
    useMongo = false;
    await ensureSeeded();
    console.warn(`MongoDB Atlas unavailable: ${err.message}`);
    console.warn('Running with local JSON database fallback: server/data/local-db.json');
    console.warn('Replace <db_password> in .env and restart to switch to MongoDB Atlas.');
  }

  app.listen(PORT, () => {
    console.log(`UdhaarEase API running on http://localhost:${PORT}`);
    console.log(
      `Gmail SMTP configured: ${isEmailConfigured() ? 'YES' : 'NO (set EMAIL_USER & EMAIL_APP_PASSWORD in .env)'}`
    );
    startEmailReminderScheduler(getSnapshotData, persistReminderLog);
  });
}

startServer();
