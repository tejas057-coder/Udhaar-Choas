const API_BASE = import.meta.env.VITE_API_BASE || '/api';
const TOKEN_KEY = 'udhaarease_auth_token';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(localStorage.getItem(TOKEN_KEY) ? { Authorization: `Bearer ${localStorage.getItem(TOKEN_KEY)}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const err = new Error(data?.error || `Request failed (${response.status})`);
    err.status = response.status;
    err.payload = data;
    throw err;
  }

  return data;
}

export const api = {
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/auth/me'),
  logout: () => localStorage.removeItem(TOKEN_KEY),
  saveToken: (token) => localStorage.setItem(TOKEN_KEY, token),
  bootstrap: () => request('/bootstrap'),
  saveSettings: (payload) =>
    request('/settings', { method: 'PUT', body: JSON.stringify(payload) }),
  createCustomer: (payload) =>
    request('/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id, payload) =>
    request(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateConsent: (id, emailConsent) =>
    request(`/customers/${id}/consent`, {
      method: 'PATCH',
      body: JSON.stringify({ emailConsent }),
    }),
  deleteCustomer: (id) => request(`/customers/${id}`, { method: 'DELETE' }),
  createTransaction: (payload) =>
    request('/transactions', { method: 'POST', body: JSON.stringify(payload) }),
  createCustomerWithTransaction: (customer, transaction) =>
    request('/customers-with-transaction', {
      method: 'POST',
      body: JSON.stringify({ customer, transaction }),
    }),
  deleteTransaction: (id) => request(`/transactions/${id}`, { method: 'DELETE' }),
  logReminder: (payload) =>
    request('/reminders', { method: 'POST', body: JSON.stringify(payload) }),
  sendEmailReminder: (payload) =>
    request('/reminders/send-email', { method: 'POST', body: JSON.stringify(payload) }),
  resetLedger: () => request('/reset-ledger', { method: 'POST' }),
};
