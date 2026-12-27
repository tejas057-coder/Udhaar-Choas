import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SHOP_SETTINGS, INITIAL_CUSTOMERS } from './initialData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'local-db.json');

function makeId() {
  return crypto.randomBytes(12).toString('hex');
}

function createInitialDb() {
  const now = new Date().toISOString();
  return {
    shopProfile: {
      name: DEFAULT_SHOP_SETTINGS.name,
      phone: DEFAULT_SHOP_SETTINGS.phone,
      address: DEFAULT_SHOP_SETTINGS.address,
      upiId: DEFAULT_SHOP_SETTINGS.upiId,
      defaultLanguage: DEFAULT_SHOP_SETTINGS.defaultLanguage,
    },
    customers: INITIAL_CUSTOMERS.map((c) => ({
      id: makeId(),
      name: c.name,
      phone: c.phone,
      email: c.email || '',
      address: c.address,
      note: c.note,
      emailConsent: c.emailConsent !== undefined ? c.emailConsent : true,
      lastRemindedAt: null,
      createdAt: now,
      updatedAt: now,
    })),
    transactions: [],
    reminderHistory: [],
  };
}

function readDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.customers)) {
      throw new Error('Invalid local DB format');
    }
    return {
      shopProfile: parsed.shopProfile || createInitialDb().shopProfile,
      customers: parsed.customers,
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
      reminderHistory: Array.isArray(parsed.reminderHistory) ? parsed.reminderHistory : [],
    };
  } catch {
    const initial = createInitialDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
}

function writeDb(db) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');
}

export const localStore = {
  bootstrap() {
    return readDb();
  },
  getSettings() {
    return readDb().shopProfile;
  },
  saveSettings(payload) {
    const db = readDb();
    db.shopProfile = {
      name: String(payload.name).trim(),
      phone: String(payload.phone || '').trim(),
      address: String(payload.address || '').trim(),
      upiId: String(payload.upiId || '').trim(),
      defaultLanguage: ['en', 'hi', 'mr'].includes(payload.defaultLanguage)
        ? payload.defaultLanguage
        : 'en',
    };
    writeDb(db);
    return db.shopProfile;
  },
  listCustomers() {
    return readDb().customers;
  },
  createCustomer(payload) {
    const db = readDb();
    const now = new Date().toISOString();
    const customer = {
      id: makeId(),
      name: String(payload.name).trim(),
      phone: String(payload.phone || '').trim(),
      email: String(payload.email || '').trim().toLowerCase(),
      address: String(payload.address || '').trim(),
      note: String(payload.note || '').trim(),
      emailConsent: payload.emailConsent !== undefined ? Boolean(payload.emailConsent) : true,
      lastRemindedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.customers.push(customer);
    writeDb(db);
    return customer;
  },
  updateCustomer(id, payload) {
    const db = readDb();
    const idx = db.customers.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    db.customers[idx] = {
      ...db.customers[idx],
      name: String(payload.name).trim(),
      phone: String(payload.phone || '').trim(),
      email: String(payload.email || '').trim().toLowerCase(),
      address: String(payload.address || '').trim(),
      note: String(payload.note || '').trim(),
      updatedAt: new Date().toISOString(),
    };
    writeDb(db);
    return db.customers[idx];
  },
  updateConsent(id, emailConsent) {
    const db = readDb();
    const idx = db.customers.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    db.customers[idx] = {
      ...db.customers[idx],
      emailConsent: Boolean(emailConsent),
      updatedAt: new Date().toISOString(),
    };
    writeDb(db);
    return db.customers[idx];
  },
  deleteCustomer(id) {
    const db = readDb();
    const before = db.customers.length;
    db.customers = db.customers.filter((c) => c.id !== id);
    if (db.customers.length === before) return false;
    db.transactions = db.transactions.filter((t) => t.customerId !== id);
    db.reminderHistory = db.reminderHistory.filter((r) => r.customerId !== id);
    writeDb(db);
    return true;
  },
  listTransactions() {
    return readDb().transactions;
  },
  createTransaction(payload) {
    const db = readDb();
    const exists = db.customers.some((c) => c.id === payload.customerId);
    if (!exists) return null;
    const now = new Date().toISOString();
    const txn = {
      id: makeId(),
      customerId: payload.customerId,
      type: payload.type,
      amount: Number(Number(payload.amount).toFixed(2)),
      date: payload.date,
      dueDate: payload.dueDate || null,
      note: String(payload.note || '').trim(),
      source: payload.source === 'voice' ? 'voice' : 'manual',
      createdAt: now,
      updatedAt: now,
    };
    db.transactions.unshift(txn);
    writeDb(db);
    return txn;
  },
  createCustomerWithTransaction(custPayload, txnPayload) {
    const customer = this.createCustomer(custPayload);
    const transaction = this.createTransaction({
      ...txnPayload,
      customerId: customer.id,
    });
    return { customer, transaction };
  },
  deleteTransaction(id) {
    const db = readDb();
    const before = db.transactions.length;
    db.transactions = db.transactions.filter((t) => t.id !== id);
    if (db.transactions.length === before) return false;
    writeDb(db);
    return true;
  },
  listReminders() {
    return readDb().reminderHistory;
  },
  logReminder(payload) {
    const db = readDb();
    const record = {
      id: makeId(),
      customerId: payload.customerId,
      customerName: String(payload.customerName || '').trim(),
      customerEmail: String(payload.customerEmail || '').trim(),
      statementNumber: String(payload.statementNumber || '').trim(),
      date: payload.date,
      type: payload.type || 'statement',
      language: payload.language || 'en',
      amountDue: Number(payload.amountDue) || 0,
      channel: payload.channel || 'email_manual',
      status: payload.status || 'sent',
      messageId: payload.messageId || null,
      errorMessage: payload.errorMessage || '',
      createdAt: new Date().toISOString(),
    };
    db.reminderHistory.push(record);
    if (
      (record.channel === 'email_manual' || record.channel === 'email_auto') &&
      record.status === 'sent'
    ) {
      const idx = db.customers.findIndex((c) => c.id === record.customerId);
      if (idx !== -1) {
        db.customers[idx].lastRemindedAt = record.date;
      }
    }
    writeDb(db);
    return record;
  },
  resetLedger() {
    const fresh = createInitialDb();
    writeDb(fresh);
    return fresh;
  },
};
