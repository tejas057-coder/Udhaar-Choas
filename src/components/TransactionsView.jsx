import { useState, useMemo } from 'react';
import { Search, Plus, ArrowDownLeft, ArrowUpRight, Trash2, Mic } from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';
import { formatDate, formatINR, formatShortDate } from '../utils/format';

export default function TransactionsView({
  transactions,
  customerMap,
  onSelectCustomer,
  onOpenAddUdhaar,
  onOpenRecordPayment,
  onDeleteTransaction,
}) {
  const [from,setFrom]=useState('');
  const [to,setTo]=useState('');
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'udhaar' | 'payment'
  const [pendingDelete, setPendingDelete] = useState(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...transactions]
      .sort((a, b) => {
        const cmp = b.date.localeCompare(a.date);
        if (cmp !== 0) return cmp;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      })
      .filter((t) => {
        if ((from && t.date < from) || (to && t.date > to)) return false;
        if (typeFilter !== 'all' && t.type !== typeFilter) return false;
        if (!q) return true;
        const custName = (customerMap[t.customerId]?.name || '').toLowerCase();
        return custName.includes(q) || (t.note || '').toLowerCase().includes(q);
      });
  }, [transactions, customerMap, query, typeFilter, from, to]);

  const totals = useMemo(() => {
    let udhaar = 0;
    let payment = 0;
    for (const t of filtered) {
      if (t.type === 'udhaar') udhaar += Number(t.amount) || 0;
      else payment += Number(t.amount) || 0;
    }
    return { udhaar, payment };
  }, [filtered]);

  const handleDelete = (txn) => {
    const name = customerMap[txn.customerId]?.name || 'this customer';
    setPendingDelete({ txn, name });
  };

  return (
    <div className="history space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1F2421]">Transactions</h1>
          <p className="mt-0.5 text-sm text-[#646B66]">
            {filtered.length} of {transactions.length} entries
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenRecordPayment('')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DC] bg-white px-3 py-2 text-sm font-medium text-[#1F2421] hover:bg-[#F7F6F2]"
          >
            <ArrowDownLeft className="h-4 w-4 text-[#1E4D3B]" />
            Payment
          </button>
          <button
            type="button"
            onClick={() => onOpenAddUdhaar('')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1E4D3B] px-3 py-2 text-sm font-medium text-white hover:bg-[#163A2C]"
          >
            <Plus className="h-4 w-4" />
            Add Udhaar
          </button>
        </div>
      </div>

      {/* Filters & Totals */}
      <div className="filters flex flex-col gap-3 rounded-lg border border-[#E5E2DC] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B908C]" />
          <input
            type="search" aria-label="Search transactions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer or note…"
            className="w-full rounded-md border border-[#E5E2DC] bg-[#FAF9F6] py-1.5 pl-9 pr-3 text-sm text-[#1F2421] outline-none placeholder:text-[#8B908C] focus:border-[#1E4D3B] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex rounded-md border border-[#E5E2DC] bg-[#F7F6F2] p-0.5 text-xs">
            {[
              { id: 'all', label: 'All' },
              { id: 'udhaar', label: 'Udhaar' },
              { id: 'payment', label: 'Payments' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  typeFilter === t.id
                    ? 'bg-white text-[#1E4D3B] shadow-xs'
                    : 'text-[#646B66] hover:text-[#1F2421]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="hidden items-center gap-3 text-xs tabular-nums md:flex">
            <span className="text-[#646B66]">
              Udhaar: <strong className="text-[#B42318]">{formatINR(totals.udhaar)}</strong>
            </span>
            <span className="text-[#646B66]">
              Collected: <strong className="text-[#1E4D3B]">{formatINR(totals.payment)}</strong>
            </span>
          </div>
        </div>
      </div>

      <div className="range">
        <label>From<input type="date" max={to} value={from} onChange={e=>setFrom(e.target.value)}/></label>
        <label>To<input type="date" min={from} value={to} onChange={e=>setTo(e.target.value)}/></label>
        {(from||to||query||typeFilter!=='all') && <button onClick={()=>{setFrom('');setTo('');setQuery('');setTypeFilter('all')}}>Clear filters</button>}
        {from && to && from>to && <span role="alert" className="text-overdue">End date must follow start date.</span>}
      </div>
      <div className="overflow-hidden rounded-lg border border-[#E5E2DC] bg-white">
        {filtered.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-[#1F2421]">No transactions found</p>
            <p className="mt-1 text-xs text-[#646B66]">
              Adjust your search or record a new udhaar or payment entry.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#ECEAE4] bg-[#FAF9F6] text-xs font-medium text-[#646B66]">
                  <th className="px-5 py-3">Date</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="hidden px-4 py-3 md:table-cell">Note</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Due Date</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE4]">
                {filtered.map((txn) => {
                  const cust = customerMap[txn.customerId];
                  const isUdhaar = txn.type === 'udhaar';
                  return (
                    <tr key={txn.id} className="hover:bg-[#FAF9F6]">
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-[#646B66]">
                        {formatDate(txn.date)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => cust && onSelectCustomer(cust.id)}
                          className="font-medium text-[#1F2421] hover:text-[#1E4D3B] hover:underline"
                        >
                          {cust?.name || 'Unknown'}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              isUdhaar ? 'text-[#B42318]' : 'text-[#1E4D3B]'
                            }`}
                          >
                            {isUdhaar ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDownLeft className="h-3.5 w-3.5" />
                            )}
                            {isUdhaar ? 'Udhaar' : 'Payment'}
                          </span>
                          {txn.source === 'voice' && (
                            <span
                              className="inline-flex items-center text-[#646B66]"
                              title="Added via Voice Entry"
                            >
                              <Mic className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="hidden max-w-[240px] truncate px-4 py-3 text-xs text-[#646B66] md:table-cell">
                        {txn.note || '—'}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-xs text-[#646B66] sm:table-cell">
                        {isUdhaar && txn.dueDate ? formatShortDate(txn.dueDate) : '—'}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums ${
                          isUdhaar ? 'text-[#B42318]' : 'text-[#1E4D3B]'
                        }`}
                      >
                        {isUdhaar ? '+' : '−'}
                        {formatINR(txn.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDelete(txn)}
                          className="rounded p-1 text-[#8B908C] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                          title="Delete transaction"
                          aria-label="Delete transaction"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={Boolean(pendingDelete)}
        title="Delete transaction?"
        message={
          pendingDelete
            ? `Remove this ${pendingDelete.txn.type} entry of ${formatINR(pendingDelete.txn.amount)} for ${pendingDelete.name}?`
            : ''
        }
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => pendingDelete && onDeleteTransaction(pendingDelete.txn.id)}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
