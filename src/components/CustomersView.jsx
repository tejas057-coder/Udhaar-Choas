import {Button, Table} from './UI';
import { useState, useMemo } from 'react';
import { Search, UserPlus, ArrowDownLeft, Plus, ChevronRight } from 'lucide-react';
import { formatINR, formatPhoneDisplay, formatShortDate } from '../utils/format';

export default function CustomersView({
  customers,
  onAddCustomer,
  onSelectCustomer,
  onOpenAddUdhaar,
  onOpenRecordPayment,
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'due' | 'overdue' | 'settled'
  const [sortBy, setSortBy] = useState('balance_desc');

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (filter === 'due' && c.balance <= 0) return false;
        if (filter === 'overdue' && !c.isOverdue) return false;
        if (filter === 'settled' && c.balance > 0) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          (c.phone || '').includes(q.replace(/[ +()-]/g,'') || q) ||
          (c.address || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'balance_desc') return b.balance - a.balance;
        if (sortBy === 'overdue_desc') return b.maxOverdueDays - a.maxOverdueDays || b.balance - a.balance;
        if (sortBy === 'name_asc') return a.name.localeCompare(b.name);
        return 0;
      });
  }, [customers, query, filter, sortBy]);

  const counts = useMemo(
    () => ({
      all: customers.length,
      due: customers.filter((c) => c.balance > 0).length,
      overdue: customers.filter((c) => c.isOverdue).length,
      settled: customers.filter((c) => c.balance === 0).length,
    }),
    [customers]
  );

  return (
    <div className="directory space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#1C2923]">Customers</h1>
          <p className="mt-0.5 text-sm text-[#646B66]">
            {counts.all} accounts · {counts.overdue} overdue
          </p>
        </div>
        <Button
          type="button"
          onClick={onAddCustomer}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#214F38] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-[#102C24]"
        >
          <UserPlus className="h-4 w-4" />
          Add Customer
        </Button>
      </div>

      {/* Controls */}
      <div className="filters flex flex-col gap-3 rounded-lg border border-[#DDE3D9] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8B908C]" />
          <input
            type="search" aria-label="Search customers"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, phone, email or area"
            className="w-full rounded-md border border-[#DDE3D9] bg-[#F7F9F5] py-1.5 pl-9 pr-3 text-sm text-[#1C2923] outline-none placeholder:text-[#8B908C] focus:border-[#214F38] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-[#DDE3D9] bg-[#F5F6F1] p-0.5 text-xs">
            {[
              { id: 'all', label: `All (${counts.all})` },
              { id: 'due', label: `Due (${counts.due})` },
              { id: 'overdue', label: `Overdue (${counts.overdue})` },
              { id: 'settled', label: `Settled (${counts.settled})` },
            ].map((tab) => (
              <Button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  filter === tab.id
                    ? 'bg-white text-[#214F38] shadow-xs'
                    : 'text-[#646B66] hover:text-[#1C2923]'
                }`}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort customers"
            className="rounded-md border border-[#DDE3D9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C2923] outline-none focus:border-[#214F38]"
          >
            <option value="balance_desc">Highest due</option>
            <option value="overdue_desc">Most overdue</option>
            <option value="name_asc">Name (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-[#DDE3D9] bg-white">
        {filteredCustomers.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-[#1C2923]">{customers.length ? 'No matching customers' : 'No customers yet'}</p>
            <p className="mt-1 text-xs text-[#646B66]">
              {query || filter !== 'all'
                ? 'Try clearing your search or changing the filter.'
                : 'Add your first customer to start recording udhaar.'}
            </p>
            {!query && filter === 'all' && (
              <Button
                type="button"
                onClick={onAddCustomer}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#214F38] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#102C24]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Add Customer
              </Button>
            )}
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="customer-table overflow-x-auto clean-scroll">
              <Table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E9EDE6] bg-[#F7F9F5] text-xs font-medium text-[#646B66]">
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-4 py-3">Contact</th>
                    <th className="px-4 py-3 text-right">Total Udhaar</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Balance Due</th>
                    <th className="px-4 py-3">Due Date</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9EDE6]">
                  {filteredCustomers.map((c) => (
                    <tr
                      key={c.id}
                      className="cursor-pointer transition-colors hover:bg-[#F7F9F5]"
                      onClick={() => onSelectCustomer(c.id)}
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#1C2923]"><Button onClick={e=>{e.stopPropagation();onSelectCustomer(c.id)}}>{c.name}</Button></p>
                        {c.address && (
                          <p className="text-xs text-[#646B66]">{c.address}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-[#646B66] tabular-nums">
                        {formatPhoneDisplay(c.phone)}
                    {c.email && <span className="block max-w-48 truncate text-xs text-muted" title={c.email}>{c.email}</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-[#646B66] tabular-nums">
                        {formatINR(c.totalUdhaar)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right text-[#214F38] tabular-nums">
                        {formatINR(c.totalPaid)}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums ${
                          c.isOverdue
                            ? 'text-[#B42318]'
                            : c.balance > 0
                            ? 'text-[#1C2923]'
                            : 'text-[#646B66]'
                        }`}
                      >
                        {c.balance > 0 ? formatINR(c.balance) : 'Settled'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs">
                        {c.balance === 0 ? (
                          <span className="text-[#214F38]">Paid</span>
                        ) : c.isOverdue ? (
                          <span className="font-medium text-[#B42318]">
                            {c.maxOverdueDays}d overdue
                          </span>
                        ) : c.nextDueDate ? (
                          <span className="text-[#646B66]">
                            {formatShortDate(c.nextDueDate)}
                          </span>
                        ) : (
                          <span className="text-[#646B66]">—</span>
                        )}
                      </td>
                      <td
                        className="whitespace-nowrap px-5 py-3.5 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            type="button"
                            onClick={() => onOpenAddUdhaar(c.id)}
                            className="inline-flex items-center gap-1 rounded border border-[#DDE3D9] bg-white px-2 py-1 text-xs font-medium text-[#1C2923] hover:bg-[#F5F6F1]"
                            title="Add Udhaar"
                          >
                            <Plus className="h-3 w-3" />
                            Udhaar
                          </Button>
                          {c.balance > 0 && (
                            <Button
                              type="button"
                              onClick={() => onOpenRecordPayment(c.id)}
                              className="inline-flex items-center gap-1 rounded border border-[#C9DDD4] bg-[#EDF4E8] px-2 py-1 text-xs font-medium text-[#214F38] hover:bg-[#DDE9E3]"
                              title="Record Payment"
                            >
                              <ArrowDownLeft className="h-3 w-3" />
                              Payment
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>

            {/* Mobile Card List */}
            <ul className="customer-list divide-y divide-[#E9EDE6]">
              {filteredCustomers.map((c) => (
                <li key={c.id}>
                  <Button
                    type="button"
                    onClick={() => onSelectCustomer(c.id)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors active:bg-[#F7F9F5]"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#1C2923]">{c.name}</p>
                      <p className="mt-0.5 text-xs text-[#646B66] tabular-nums">
                        {formatPhoneDisplay(c.phone)}
                    {c.email && <span className="block max-w-48 truncate text-xs text-muted" title={c.email}>{c.email}</span>}
                      </p>
                      {c.isOverdue && (
                        <p className="mt-0.5 text-xs font-medium text-[#B42318]">
                          {c.maxOverdueDays} days overdue
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p
                          className={`text-sm font-semibold tabular-nums ${
                            c.isOverdue
                              ? 'text-[#B42318]'
                              : c.balance > 0
                              ? 'text-[#1C2923]'
                              : 'text-[#214F38]'
                          }`}
                        >
                          {c.balance > 0 ? formatINR(c.balance) : 'Settled'}
                        </p>
                        {c.balance > 0 && c.nextDueDate && !c.isOverdue && (
                          <p className="text-[11px] text-[#646B66]">
                            Due {formatShortDate(c.nextDueDate)}
                          </p>
                        )}
                      </div>
                      <ChevronRight className="h-4 w-4 text-[#9AA09C]" />
                    </div>
                  </Button>
                <div className="flex gap-5 px-4 pb-3 text-forest text-sm font-medium">
                  <Button onClick={()=>onOpenAddUdhaar(c.id)}>+ Udhaar</Button>
                  {c.balance>0 && <Button onClick={()=>onOpenRecordPayment(c.id)}>Record payment</Button>}
                </div></li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
