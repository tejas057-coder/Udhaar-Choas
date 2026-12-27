import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DB_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'local-db.json');
const makeId = () => crypto.randomBytes(12).toString('hex');
function readDb() {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify({ shops: [], ledgers: {} }, null, 2));
  try { const data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); return { shops: data.shops || [], ledgers: data.ledgers || {} }; }
  catch { return { shops: [], ledgers: {} }; }
}
const getLedger = (db, shopId) => db.ledgers[String(shopId)] || (db.ledgers[String(shopId)] = { shopProfile: {}, customers: [], transactions: [], reminderHistory: [] });
const save = (db) => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));

export const localStore = {
  getShop(id) { return readDb().shops.find(s => s.id === String(id)) || null; },
  getShopByEmail(email) { return readDb().shops.find(s => s.email === email) || null; },
  registerShop(payload) { const db=readDb(); if(db.shops.some(s=>s.email===payload.email)) return {error:'An account with this email already exists.'}; const shop={...payload,id:makeId()}; db.shops.push(shop); db.ledgers[shop.id]={shopProfile:{name:shop.shopName,phone:shop.mobileNumber,address:'',upiId:'',defaultLanguage:'en'},customers:[],transactions:[],reminderHistory:[]}; save(db); return {shop}; },
  bootstrap(id) { return getLedger(readDb(),id); },
  getSettings(id) { return this.bootstrap(id).shopProfile; },
  saveSettings(id,p) { const db=readDb(),l=getLedger(db,id); l.shopProfile={name:String(p.name).trim(),phone:String(p.phone||'').trim(),address:String(p.address||'').trim(),upiId:String(p.upiId||'').trim(),defaultLanguage:['en','hi','mr'].includes(p.defaultLanguage)?p.defaultLanguage:'en'}; save(db); return l.shopProfile; },
  listCustomers(id) { return this.bootstrap(id).customers; },
  createCustomer(id,p) { const db=readDb(),l=getLedger(db,id),now=new Date().toISOString(); const c={id:makeId(),name:String(p.name).trim(),phone:String(p.phone||'').trim(),email:String(p.email||'').trim().toLowerCase(),address:String(p.address||'').trim(),note:String(p.note||'').trim(),emailConsent:p.emailConsent!==undefined?Boolean(p.emailConsent):true,lastRemindedAt:null,createdAt:now,updatedAt:now}; l.customers.push(c);save(db);return c; },
  updateCustomer(id,cid,p) { const db=readDb(),l=getLedger(db,id),i=l.customers.findIndex(c=>c.id===cid);if(i<0)return null;l.customers[i]={...l.customers[i],name:String(p.name).trim(),phone:String(p.phone||'').trim(),email:String(p.email||'').trim().toLowerCase(),address:String(p.address||'').trim(),note:String(p.note||'').trim(),updatedAt:new Date().toISOString()};save(db);return l.customers[i]; },
  updateConsent(id,cid,value) { const db=readDb(),l=getLedger(db,id),c=l.customers.find(c=>c.id===cid);if(!c)return null;c.emailConsent=Boolean(value);save(db);return c; },
  deleteCustomer(id,cid) { const db=readDb(),l=getLedger(db,id),n=l.customers.length;l.customers=l.customers.filter(c=>c.id!==cid);if(l.customers.length===n)return false;l.transactions=l.transactions.filter(t=>t.customerId!==cid);l.reminderHistory=l.reminderHistory.filter(r=>r.customerId!==cid);save(db);return true; },
  listTransactions(id) { return this.bootstrap(id).transactions; },
  createTransaction(id,p) { const db=readDb(),l=getLedger(db,id);if(!l.customers.some(c=>c.id===p.customerId))return null;const now=new Date().toISOString(),t={id:makeId(),customerId:p.customerId,type:p.type,amount:Number(Number(p.amount).toFixed(2)),date:p.date,dueDate:p.dueDate||null,note:String(p.note||'').trim(),source:p.source==='voice'?'voice':'manual',createdAt:now,updatedAt:now};l.transactions.unshift(t);save(db);return t; },
  createCustomerWithTransaction(id,cp,tp) { const c=this.createCustomer(id,cp);return {customer:c,transaction:this.createTransaction(id,{...tp,customerId:c.id})}; },
  deleteTransaction(id,tid) { const db=readDb(),l=getLedger(db,id),n=l.transactions.length;l.transactions=l.transactions.filter(t=>t.id!==tid);if(l.transactions.length===n)return false;save(db);return true; },
  listReminders(id) { return this.bootstrap(id).reminderHistory; },
  logReminder(id,p) { const db=readDb(),l=getLedger(db,id),r={...p,id:makeId(),createdAt:new Date().toISOString()};l.reminderHistory.push(r);if((r.channel==='email_manual'||r.channel==='email_auto')&&r.status==='sent'){const c=l.customers.find(c=>c.id===r.customerId);if(c)c.lastRemindedAt=r.date;}save(db);return r; },
};
