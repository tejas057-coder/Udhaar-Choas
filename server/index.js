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
import { Shop } from './models/Shop.js';
import { hashPassword, signToken, verifyPassword, verifyToken } from './auth.js';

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
  // New accounts start with an empty, private ledger.
}

function isValidObjectId(id) {
  return mongoose.Types.ObjectId.isValid(id);
}

function trialInfo(shop) {
  const trialEndsAt = new Date(shop.trialEndsAt);
  const remainingTrialDays = Math.max(0, Math.ceil((trialEndsAt.getTime() - Date.now()) / 86400000));
  return { trialEndsAt: trialEndsAt.toISOString(), remainingTrialDays, trialExpired: Date.now() >= trialEndsAt.getTime() };
}

async function authenticate(req, res, next) {
  try {
    const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    const claims = verifyToken(token);
    if (!claims) return res.status(401).json({ error: 'Please sign in to continue.' });
    const shop = useMongo ? await Shop.findById(claims.sub) : localStore.getShop(claims.sub);
    if (!shop) return res.status(401).json({ error: 'Shop account not found. Please sign in again.' });
    req.shop = shop;
    next();
  } catch (err) { next(err); }
}

function requireActiveTrial(req, res, next) {
  if (trialInfo(req.shop).trialExpired) return res.status(402).json({ error: 'Your 5-day free trial has ended. Renew to add customers or transactions.', code: 'TRIAL_EXPIRED' });
  next();
}

app.post('/api/auth/register', async (req, res, next) => {
  try {
    const shopName = String(req.body.shopName || '').trim();
    const ownerName = String(req.body.ownerName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const mobileNumber = String(req.body.mobileNumber || '').trim();
    const password = String(req.body.password || '');
    if (shopName.length < 2 || ownerName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || mobileNumber.length < 7 || password.length < 8) return res.status(400).json({ error: 'Enter a shop and owner name, valid email, mobile number, and password (at least 8 characters).' });
    const trialStartedAt = new Date();
    const details = { shopName, ownerName, email, mobileNumber, trialStartedAt, trialEndsAt: new Date(trialStartedAt.getTime() + 5 * 86400000) };
    let shop;
    if (useMongo) {
      if (await Shop.exists({ email })) return res.status(409).json({ error: 'An account with this email already exists.' });
      shop = await Shop.create({ ...details, passwordHash: hashPassword(password) });
      await ShopSettings.create({ shopId: shop._id, key: String(shop._id), name: shopName, phone: mobileNumber });
    } else {
      const result = localStore.registerShop({ ...details, passwordHash: hashPassword(password) });
      if (result.error) return res.status(409).json({ error: result.error });
      shop = result.shop;
    }
    res.status(201).json({ token: signToken(shop.id || shop._id), shop: { id: String(shop.id || shop._id), shopName, ownerName, email, mobileNumber, ...trialInfo(shop) } });
  } catch (err) { next(err); }
});

app.post('/api/auth/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const shop = useMongo ? await Shop.findOne({ email }).select('+passwordHash') : localStore.getShopByEmail(email);
    if (!shop || !verifyPassword(password, shop.passwordHash)) return res.status(401).json({ error: 'Email or password is incorrect.' });
    res.json({ token: signToken(shop.id || shop._id), shop: { id: String(shop.id || shop._id), shopName: shop.shopName, ownerName: shop.ownerName, email: shop.email, mobileNumber: shop.mobileNumber, ...trialInfo(shop) } });
  } catch (err) { next(err); }
});

app.get('/api/auth/me', authenticate, (req, res) => res.json({ shop: { id: String(req.shop.id || req.shop._id), shopName: req.shop.shopName, ownerName: req.shop.ownerName, email: req.shop.email, mobileNumber: req.shop.mobileNumber, ...trialInfo(req.shop) } }));

app.use('/api', (req, res, next) => {
  if (['/health', '/auth/register', '/auth/login'].includes(req.path)) return next();
  return authenticate(req, res, next);
});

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
app.get('/api/bootstrap', async (req, res, next) => {
  try {
    if (!useMongo) {
      return res.json({
        dbMode: 'local_json_fallback',
        emailConfigured: isEmailConfigured(),
        ...localStore.bootstrap(req.shop.id || req.shop._id),
        shop: { shopName: req.shop.shopName, ownerName: req.shop.ownerName, ...trialInfo(req.shop) },
      });
    }
    await ensureSeeded();
    const [settings, customers, transactions, reminderHistory] = await Promise.all([
      ShopSettings.findOne({ shopId: req.shop._id }).lean(),
      Customer.find({ shopId: req.shop._id }).sort({ createdAt: 1 }),
      Transaction.find({ shopId: req.shop._id }).sort({ date: -1, createdAt: -1 }),
      ReminderLog.find({ shopId: req.shop._id }).sort({ createdAt: 1 }),
    ]);

    res.json({
      dbMode: 'mongodb_atlas',
      emailConfigured: isEmailConfigured(),
      shop: { shopName: req.shop.shopName, ownerName: req.shop.ownerName, ...trialInfo(req.shop) },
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
app.get('/api/settings', async (req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.getSettings(req.shop.id || req.shop._id));
    }
    const settings = await ShopSettings.findOneAndUpdate(
      { shopId: req.shop._id },
      { $setOnInsert: { ...DEFAULT_SHOP_SETTINGS, shopId: req.shop._id, key: String(req.shop._id), name: req.shop.shopName, phone: req.shop.mobileNumber } },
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
      return res.json(localStore.saveSettings(req.shop.id || req.shop._id, { name, phone, address, upiId, defaultLanguage }));
    }
    const settings = await ShopSettings.findOneAndUpdate(
      { shopId: req.shop._id },
      {
        $set: {
          shopId: req.shop._id,
          key: String(req.shop._id),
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
app.get('/api/customers', async (req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.listCustomers(req.shop.id || req.shop._id));
    }
    const customers = await Customer.find({ shopId: req.shop._id }).sort({ createdAt: 1 });
    res.json(customers.map((c) => c.toJSON()));
  } catch (err) {
    next(err);
  }
});

app.post('/api/customers', requireActiveTrial, async (req, res, next) => {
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
        .json(localStore.createCustomer(req.shop.id || req.shop._id, { name, phone, email, address, note, emailConsent }));
    }
    const customer = await Customer.create({
      shopId: req.shop._id,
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
      const updated = localStore.updateCustomer(req.shop.id || req.shop._id, req.params.id, {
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
    const updated = await Customer.findOneAndUpdate(
      { _id: req.params.id, shopId: req.shop._id },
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
      const updated = localStore.updateConsent(req.shop.id || req.shop._id, req.params.id, consentValue);
      if (!updated) return res.status(404).json({ error: 'Customer not found.' });
      return res.json(updated);
    }
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }
    const updated = await Customer.findOneAndUpdate(
      { _id: req.params.id, shopId: req.shop._id },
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
      const ok = localStore.deleteCustomer(req.shop.id || req.shop._id, req.params.id);
      if (!ok) return res.status(404).json({ error: 'Customer not found.' });
      return res.json({ ok: true, id: req.params.id });
    }
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }
    const deleted = await Customer.findOneAndDelete({ _id: req.params.id, shopId: req.shop._id });
    if (!deleted) {
      return res.status(404).json({ error: 'Customer not found.' });
    }
    await Promise.all([
      Transaction.deleteMany({ customerId: req.params.id, shopId: req.shop._id }),
      ReminderLog.deleteMany({ customerId: req.params.id, shopId: req.shop._id }),
    ]);
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Transactions CRUD
app.get('/api/transactions', async (req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.listTransactions(req.shop.id || req.shop._id));
    }
    const txns = await Transaction.find({ shopId: req.shop._id }).sort({ date: -1, createdAt: -1 });
    res.json(txns.map((t) => t.toJSON()));
  } catch (err) {
    next(err);
  }
});

app.post('/api/transactions', requireActiveTrial, async (req, res, next) => {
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
      const txn = localStore.createTransaction(req.shop.id || req.shop._id, {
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
    const exists = await Customer.exists({ _id: customerId, shopId: req.shop._id });
    if (!exists) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    const txn = await Transaction.create({
      shopId: req.shop._id,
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
app.post('/api/customers-with-transaction', requireActiveTrial, async (req, res, next) => {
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
      const result = localStore.createCustomerWithTransaction(req.shop.id || req.shop._id,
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
      shopId: req.shop._id,
      name: String(custPayload.name).trim(),
      phone: String(custPayload.phone || '').trim(),
      email: String(custPayload.email || '').trim().toLowerCase(),
      address: String(custPayload.address || '').trim(),
      note: String(custPayload.note || 'Added via Voice Entry').trim(),
      emailConsent: true,
    });

    const transaction = await Transaction.create({
      shopId: req.shop._id,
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
      const ok = localStore.deleteTransaction(req.shop.id || req.shop._id, req.params.id);
      if (!ok) return res.status(404).json({ error: 'Transaction not found.' });
      return res.json({ ok: true, id: req.params.id });
    }
    if (!isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid transaction ID.' });
    }
    const deleted = await Transaction.findOneAndDelete({ _id: req.params.id, shopId: req.shop._id });
    if (!deleted) {
      return res.status(404).json({ error: 'Transaction not found.' });
    }
    res.json({ ok: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

// Reminder History
app.get('/api/reminders', async (req, res, next) => {
  try {
    if (!useMongo) {
      return res.json(localStore.listReminders(req.shop.id || req.shop._id));
    }
    const logs = await ReminderLog.find({ shopId: req.shop._id }).sort({ createdAt: 1 });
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

    const snapshot = await getSnapshotData(req.shop);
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
        shopId: req.shop.id || req.shop._id,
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
      shopId: req.shop.id || req.shop._id,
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
    const belongsToShop = useMongo
      ? isValidObjectId(req.body.customerId) && await Customer.exists({ _id: req.body.customerId, shopId: req.shop._id })
      : localStore.listCustomers(req.shop.id || req.shop._id).some((customer) => customer.id === req.body.customerId);
    if (!belongsToShop) return res.status(404).json({ error: 'Customer not found.' });
    const log = await persistReminderLog({
      ...req.body,
      shopId: req.shop.id || req.shop._id,
      date: req.body.date || todayISO(),
    });
    res.status(201).json(log);
  } catch (err) {
    next(err);
  }
});

async function getSnapshotData(shop) {
  if (!shop) return { shopProfile: {}, customers: [], transactions: [], reminderHistory: [] };
  if (!useMongo) {
    return localStore.bootstrap(shop.id || shop._id);
  }
  const [settings, customers, transactions, reminderHistory] = await Promise.all([
    ShopSettings.findOne({ shopId: shop._id }).lean(),
    Customer.find({ shopId: shop._id }).sort({ createdAt: 1 }),
    Transaction.find({ shopId: shop._id }).sort({ date: -1, createdAt: -1 }),
    ReminderLog.find({ shopId: shop._id }).sort({ createdAt: 1 }),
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
    return localStore.logReminder(entry.shopId, entry);
  }
  const log = await ReminderLog.create({
    shopId: entry.shopId,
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
    await Customer.findOneAndUpdate({ _id: entry.customerId, shopId: entry.shopId }, {
      $set: { lastRemindedAt: entry.date || todayISO() },
    });
  }
  return log.toJSON();
}

// Reset ledger back to the 4 seeded customers with zero balances
app.post('/api/reset-ledger', async (req, res, next) => {
  try {
    if (!useMongo) return res.json(localStore.bootstrap(req.shop.id || req.shop._id));
    await Promise.all([
      Transaction.deleteMany({ shopId: req.shop._id }),
      ReminderLog.deleteMany({ shopId: req.shop._id }),
      Customer.deleteMany({ shopId: req.shop._id }),
    ]);
    const settings = await ShopSettings.findOneAndUpdate(
      { shopId: req.shop._id },
      { $setOnInsert: { ...DEFAULT_SHOP_SETTINGS, shopId: req.shop._id, key: String(req.shop._id), name: req.shop.shopName } },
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
      customers: [],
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
