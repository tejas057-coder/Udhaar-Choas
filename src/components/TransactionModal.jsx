import { useState, useEffect } from 'react';
import Modal from './Modal';
import { addDaysISO, formatINR, todayISO } from '../utils/format';

export default function TransactionModal({
  isOpen,
  onClose,
  onSave,
  customers,
  initialType = 'udhaar',
  initialCustomerId = '',
  onRequestNewCustomer,
}) {
  const [type, setType] = useState(initialType);
  const [customerId, setCustomerId] = useState(initialCustomerId);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [dueDate, setDueDate] = useState(addDaysISO(30));
  const [dueDateTouched, setDueDateTouched] = useState(false);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (isOpen) {
      setType(initialType || 'udhaar');
      setCustomerId(initialCustomerId || (customers[0]?.id ?? ''));
      setAmount('');
      const today = todayISO();
      setDate(today);
      setDueDate(addDaysISO(30, today));
      setDueDateTouched(false);
      setNote('');
      setErrors({});
    }
  }, [isOpen, initialType, initialCustomerId, customers]);

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};

    if (!customerId) {
      nextErrors.customerId = 'Please select a customer.';
    }

    const numericAmount = parseFloat(amount);
    if (!amount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      nextErrors.amount = 'Enter a valid amount greater than ₹0.';
    } else if (numericAmount > 10000000) {
      nextErrors.amount = 'Amount seems unusually high. Please double-check.';
    }

    if (!date) {
      nextErrors.date = 'Select a transaction date.';
    }

    if (type === 'udhaar' && dueDate && dueDate < date) {
      nextErrors.dueDate = 'Due date cannot be earlier than the transaction date.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave({
      customerId,
      type,
      amount: Number(numericAmount.toFixed(2)),
      date,
      dueDate: type === 'udhaar' ? dueDate || addDaysISO(30, date) : null,
      note: note.trim(),
      source: 'manual',
    });
    onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={type === 'udhaar' ? 'Add Udhaar Entry' : 'Record Payment'}
      subtitle={
        type === 'udhaar'
          ? 'Record credit given to a customer with an optional due date.'
          : 'Record a full or partial payment received from a customer.'
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Type Toggle */}
        <div className="grid grid-cols-2 rounded-md border border-[#E5E2DC] bg-[#F7F6F2] p-1">
          <button
            type="button"
            onClick={() => setType('udhaar')}
            className={`rounded py-1.5 text-sm font-medium transition-colors ${
              type === 'udhaar'
                ? 'bg-white text-[#B42318] shadow-xs'
                : 'text-[#646B66] hover:text-[#1F2421]'
            }`}
          >
            Give Udhaar
          </button>
          <button
            type="button"
            onClick={() => setType('payment')}
            className={`rounded py-1.5 text-sm font-medium transition-colors ${
              type === 'payment'
                ? 'bg-white text-[#1E4D3B] shadow-xs'
                : 'text-[#646B66] hover:text-[#1F2421]'
            }`}
          >
            Record Payment
          </button>
        </div>

        {/* Customer Selector */}
        <div>
          <div className="flex items-center justify-between">
            <label htmlFor="txn-customer" className="block text-sm font-medium text-[#1F2421]">
              Customer <span className="text-[#B42318]">*</span>
            </label>
            {onRequestNewCustomer && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestNewCustomer();
                }}
                className="text-xs font-medium text-[#1E4D3B] hover:underline"
              >
                + New customer
              </button>
            )}
          </div>
          {customers.length === 0 ? (
            <p className="mt-1.5 rounded-md border border-[#E5E2DC] bg-[#F7F6F2] px-3 py-2 text-xs text-[#646B66]">
              No customers yet. Add a customer first to record transactions.
            </p>
          ) : (
            <select
              id="txn-customer"
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                if (errors.customerId) setErrors((prev) => ({ ...prev, customerId: '' }));
              }}
              className={`mt-1.5 w-full rounded-md border px-3 py-2 text-sm text-[#1F2421] outline-none transition-colors focus:border-[#1E4D3B] ${
                errors.customerId ? 'border-[#B42318] bg-[#FEF3F2]/40' : 'border-[#E5E2DC] bg-white'
              }`}
            >
              <option value="">Select customer…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.balance > 0 ? ` — Due ${formatINR(c.balance)}` : ' — Settled'}
                </option>
              ))}
            </select>
          )}
          {errors.customerId && (
            <p className="mt-1 text-xs text-[#B42318]">{errors.customerId}</p>
          )}
        </div>

        {/* Amount */}
        <div>
          <label htmlFor="txn-amount" className="block text-sm font-medium text-[#1F2421]">
            Amount (INR) <span className="text-[#B42318]">*</span>
          </label>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-[#646B66]">
              ₹
            </span>
            <input
              id="txn-amount"
              type="number"
              inputMode="decimal"
              step="any"
              min="1"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                if (errors.amount) setErrors((prev) => ({ ...prev, amount: '' }));
              }}
              placeholder="0"
              className={`w-full rounded-md border py-2 pl-7 pr-3 text-base font-medium text-[#1F2421] tabular-nums outline-none transition-colors placeholder:text-[#9AA09C] focus:border-[#1E4D3B] ${
                errors.amount ? 'border-[#B42318] bg-[#FEF3F2]/40' : 'border-[#E5E2DC] bg-white'
              }`}
              autoFocus
            />
          </div>
          {errors.amount && <p className="mt-1 text-xs text-[#B42318]">{errors.amount}</p>}

          {/* Quick full/partial helpers for payments */}
          {type === 'payment' && selectedCustomer && selectedCustomer.balance > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[#646B66]">Quick fill:</span>
              <button
                type="button"
                onClick={() => setAmount(String(selectedCustomer.balance))}
                className="rounded border border-[#C9DDD4] bg-[#EDF3F0] px-2 py-0.5 text-xs font-medium text-[#1E4D3B] hover:bg-[#DDE9E3]"
              >
                Full ({formatINR(selectedCustomer.balance)})
              </button>
              {selectedCustomer.balance >= 200 && (
                <button
                  type="button"
                  onClick={() => setAmount(String(Math.round(selectedCustomer.balance / 2)))}
                  className="rounded border border-[#E5E2DC] bg-[#F7F6F2] px-2 py-0.5 text-xs font-medium text-[#1F2421] hover:bg-[#ECEAE4]"
                >
                  Half ({formatINR(Math.round(selectedCustomer.balance / 2))})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Dates */}
        <div className={`grid gap-3 ${type === 'udhaar' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
          <div>
            <label htmlFor="txn-date" className="block text-sm font-medium text-[#1F2421]">
              Date <span className="text-[#B42318]">*</span>
            </label>
            <input
              id="txn-date"
              type="date"
              value={date}
              onChange={(e) => {
                const nextDate = e.target.value;
                setDate(nextDate);
                if (!dueDateTouched && nextDate) {
                  setDueDate(addDaysISO(30, nextDate));
                }
                if (errors.date) setErrors((prev) => ({ ...prev, date: '' }));
              }}
              className="mt-1.5 w-full rounded-md border border-[#E5E2DC] bg-white px-3 py-2 text-sm text-[#1F2421] outline-none transition-colors focus:border-[#1E4D3B]"
            />
            {errors.date && <p className="mt-1 text-xs text-[#B42318]">{errors.date}</p>}
          </div>

          {type === 'udhaar' && (
            <div>
              <label htmlFor="txn-due" className="block text-sm font-medium text-[#1F2421]">
                Payment Due Date <span className="text-xs font-normal text-[#646B66]">(30d default)</span>
              </label>
              <input
                id="txn-due"
                type="date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setDueDateTouched(true);
                  if (errors.dueDate) setErrors((prev) => ({ ...prev, dueDate: '' }));
                }}
                className={`mt-1.5 w-full rounded-md border px-3 py-2 text-sm text-[#1F2421] outline-none transition-colors focus:border-[#1E4D3B] ${
                  errors.dueDate ? 'border-[#B42318] bg-[#FEF3F2]/40' : 'border-[#E5E2DC] bg-white'
                }`}
              />
              {errors.dueDate && (
                <p className="mt-1 text-xs text-[#B42318]">{errors.dueDate}</p>
              )}
            </div>
          )}
        </div>

        {/* Note */}
        <div>
          <label htmlFor="txn-note" className="block text-sm font-medium text-[#1F2421]">
            Note / Items <span className="text-xs font-normal text-[#646B66]">(Optional)</span>
          </label>
          <input
            id="txn-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              type === 'udhaar'
                ? 'e.g. Atta 10kg, cooking oil, sugar'
                : 'e.g. Paid via UPI / Cash'
            }
            className="mt-1.5 w-full rounded-md border border-[#E5E2DC] bg-white px-3 py-2 text-sm text-[#1F2421] outline-none transition-colors placeholder:text-[#9AA09C] focus:border-[#1E4D3B]"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#ECEAE4] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#E5E2DC] bg-white px-4 py-2 text-sm font-medium text-[#1F2421] transition-colors hover:bg-[#F7F6F2]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={customers.length === 0}
            className={`rounded-md px-4 py-2 text-sm font-medium text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              type === 'udhaar'
                ? 'bg-[#B42318] hover:bg-[#931C13]'
                : 'bg-[#1E4D3B] hover:bg-[#163A2C]'
            }`}
          >
            {type === 'udhaar' ? 'Save Udhaar' : 'Save Payment'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
