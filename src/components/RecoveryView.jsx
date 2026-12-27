import {Button, Table} from './UI';
import {downloadStatementPDF} from './pdfDownloads';
import {generateStatementNumber} from '../utils/ledger';
import { useState, useMemo } from 'react';
import { Mail, ArrowDownLeft, CheckCircle2 } from 'lucide-react';
import { formatINR, formatShortDate } from '../utils/format';

export default function RecoveryView({
  customers, shopProfile,
  reminderHistory = [],
  onOpenReminder,
  onOpenRecordPayment,
  onSelectCustomer,
}) {
  const [sort,setSort]=useState('priority');
  const [late,setLate]=useState(false);
  const [pdfError,setPdfError]=useState('');
  const [priorityFilter, setPriorityFilter] = useState('all'); // 'all' | 'high' | 'medium' | 'low'

  const dueCustomers = useMemo(() => {
    return customers
      .filter((c) => c.balance > 0)
      .sort((a, b) => b.priorityScore - a.priorityScore || b.balance - a.balance);
  }, [customers]);

  const groups = useMemo(() => {
    const high = dueCustomers.filter((c) => c.priority === 'high');
    const medium = dueCustomers.filter((c) => c.priority === 'medium');
    const low = dueCustomers.filter((c) => c.priority === 'low');
    const sum = (list) => list.reduce((acc, c) => acc + c.balance, 0);
    return {
      high: { count: high.length, amount: sum(high) },
      medium: { count: medium.length, amount: sum(medium) },
      low: { count: low.length, amount: sum(low) },
    };
  }, [dueCustomers]);

  const visibleCustomers = useMemo(() => {
    const rows=dueCustomers.filter(c=>(!late||c.isOverdue) && (priorityFilter==='all'||c.priority===priorityFilter));
    if(sort==='amount') rows.sort((a,b)=>b.balance-a.balance);
    if(sort==='age') rows.sort((a,b)=>b.maxOverdueDays-a.maxOverdueDays);
    if(sort==='name') rows.sort((a,b)=>a.name.localeCompare(b.name));
    return rows;
  }, [dueCustomers, priorityFilter, sort, late]);

  return (
    <div className="collections space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#1C2923]">
          Collections
        </h1>
        <p className="mt-0.5 text-sm text-[#646B66]">
          {dueCustomers.length} open accounts · {dueCustomers.filter(c=>c.isOverdue).length} overdue
        </p>
      </div>

      {/* Priority Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Button
          type="button"
          onClick={() => setPriorityFilter(priorityFilter === 'high' ? 'all' : 'high')}
          className={`rounded-lg border p-4 text-left transition-colors ${
            priorityFilter === 'high'
              ? 'border-[#B42318] bg-[#FEF3F2]'
              : 'border-[#DDE3D9] bg-white hover:border-[#FECDCA]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#B42318]">
              High Priority
            </span>
            <span className="text-xs font-medium text-[#646B66]">
              {groups.high.count} customer{groups.high.count === 1 ? '' : 's'}
            </span>
          </div>
          <p className="mt-2 text-xl font-semibold text-[#1C2923] tabular-nums">
            {formatINR(groups.high.amount)}
          </p>
          <p className="mt-1 text-xs text-[#646B66]">
            15+ days late, 7+ days & ₹2k+, or overdue ₹5k+
          </p>
        </Button>

        <Button
          type="button"
          onClick={() => setPriorityFilter(priorityFilter === 'medium' ? 'all' : 'medium')}
          className={`rounded-lg border p-4 text-left transition-colors ${
            priorityFilter === 'medium'
              ? 'border-[#9A5B13] bg-[#FEF7EC]'
              : 'border-[#DDE3D9] bg-white hover:border-[#FDE4B8]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#9A5B13]">
              Medium Priority
            </span>
            <span className="text-xs font-medium text-[#646B66]">
              {groups.medium.count} customer{groups.medium.count === 1 ? '' : 's'}
            </span>
          </div>
          <p className="mt-2 text-xl font-semibold text-[#1C2923] tabular-nums">
            {formatINR(groups.medium.amount)}
          </p>
          <p className="mt-1 text-xs text-[#646B66]">
            1–14 days late, or ₹1.5k+ due within 3 days
          </p>
        </Button>

        <Button
          type="button"
          onClick={() => setPriorityFilter(priorityFilter === 'low' ? 'all' : 'low')}
          className={`rounded-lg border p-4 text-left transition-colors ${
            priorityFilter === 'low'
              ? 'border-[#214F38] bg-[#EDF4E8]'
              : 'border-[#DDE3D9] bg-white hover:border-[#C9DDD4]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
              Low Priority
            </span>
            <span className="text-xs font-medium text-[#646B66]">
              {groups.low.count} customer{groups.low.count === 1 ? '' : 's'}
            </span>
          </div>
          <p className="mt-2 text-xl font-semibold text-[#1C2923] tabular-nums">
            {formatINR(groups.low.amount)}
          </p>
          <p className="mt-1 text-xs text-[#646B66]">
            Not yet overdue — gentle follow-up
          </p>
        </Button>
      </div>

      <div className="range">
        <label><input type="checkbox" checked={late} onChange={e=>setLate(e.target.checked)}/> Overdue only</label>
        <select value={sort} aria-label="Sort collections" onChange={e=>setSort(e.target.value)}>
          <option value="priority">Priority first</option><option value="age">Most overdue</option>
          <option value="amount">Highest balance</option><option value="name">Name (A–Z)</option>
        </select>
        {pdfError && <p role="alert" className="text-overdue">{pdfError}</p>}
      </div>
      <section className="overflow-hidden rounded-lg border border-[#DDE3D9] bg-white">
        <div className="flex items-center justify-between border-b border-[#E9EDE6] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#1C2923]">
            {priorityFilter === 'all'
              ? `Collection queue (${visibleCustomers.length})`
              : `${priorityFilter.charAt(0).toUpperCase() + priorityFilter.slice(1)} Priority (${visibleCustomers.length})`}
          </h2>
          {priorityFilter !== 'all' && (
            <Button
              type="button"
              onClick={() => setPriorityFilter('all')}
              className="text-xs font-medium text-[#214F38] hover:underline"
            >
              Show all
            </Button>
          )}
        </div>

        {visibleCustomers.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-[#214F38]" />
            <p className="mt-2 text-sm font-medium text-[#1C2923]">
              Nothing in this queue
            </p>
            <p className="mt-1 text-xs text-[#646B66]">
              No outstanding balances match this selection.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto clean-scroll">
            <Table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E9EDE6] bg-[#F7F9F5] text-xs font-medium text-[#646B66]">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-4 py-3">Priority & Reason</th>
                  <th className="hidden px-4 py-3 sm:table-cell">Due Status</th>
                  <th className="px-4 py-3 text-right">Pending</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EDE6]">
                {visibleCustomers.map((c) => {
                  const dotClass =
                    c.priority === 'high'
                      ? 'bg-[#B42318]'
                      : c.priority === 'medium'
                      ? 'bg-[#9A5B13]'
                      : 'bg-[#646B66]';
                  const textClass =
                    c.priority === 'high'
                      ? 'text-[#B42318]'
                      : c.priority === 'medium'
                      ? 'text-[#9A5B13]'
                      : 'text-[#4B5563]';

                  return (
                    <tr key={c.id} className="hover:bg-[#F7F9F5]">
                      <td className="px-5 py-3">
                        <Button
                          type="button"
                          onClick={() => onSelectCustomer(c.id)}
                          className="font-medium text-[#1C2923] hover:text-[#214F38] hover:underline"
                        >
                          {c.name}
                        </Button>
                        <p className="text-xs text-[#646B66]">
                          {c.email || 'No email address'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold capitalize ${textClass}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                          {c.priority}
                        </span>
                        <p className="mt-0.5 text-xs text-[#646B66]">{c.priorityReason}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs sm:table-cell">
                        {c.maxOverdueDays > 0 ? (
                          <span className="font-medium text-[#B42318]">
                            {c.maxOverdueDays} day{c.maxOverdueDays === 1 ? '' : 's'} overdue
                          </span>
                        ) : c.nextDueDate ? (
                          <span className="text-[#646B66]">
                            Due {formatShortDate(c.nextDueDate)}
                          </span>
                        ) : (
                          <span className="text-[#646B66]">Pending</span>
                        )}
                        {c.lastRemindedAt && (
                          <p className="mt-0.5 text-[11px] text-[#646B66]">
                            Reminded {formatShortDate(c.lastRemindedAt)}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold text-[#1C2923] tabular-nums">
                        {formatINR(c.balance)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <Button
                            type="button"
                            onClick={() => onOpenRecordPayment(c.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#DDE3D9] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C2923] hover:bg-[#F5F6F1] sm:inline-flex"
                          >
                            <ArrowDownLeft className="h-3.5 w-3.5 text-[#214F38]" />
                            Payment
                          </Button>
                          <Button
                            type="button"
                            onClick={() => onOpenReminder(c)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#214F38] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#102C24]"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            Email
                          </Button><Button className="pdf" title="Download statement PDF" onClick={async()=>{
                            setPdfError('');
                            try {await downloadStatementPDF({customer:c,shopProfile,statementNumber:generateStatementNumber(c.id)})}
                            catch {setPdfError('Could not download the statement. Try again.')}
                          }}>PDF</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        )}
      </section>

      {/* Reminder Delivery History */}
      {reminderHistory.length > 0 && (
        <section className="overflow-hidden rounded-lg border border-[#DDE3D9] bg-white">
          <div className="border-b border-[#E9EDE6] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[#1C2923]">
              Reminder History ({reminderHistory.length})
            </h2>
          </div>
          <div className="overflow-x-auto clean-scroll">
            <Table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E9EDE6] bg-[#F7F9F5] text-xs font-medium text-[#646B66]">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="hidden px-4 py-2.5 sm:table-cell">Statement #</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-5 py-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EDE6]">
                {[...reminderHistory].reverse().slice(0, 10).map((entry) => {
                  const statusLabel =
                    entry.status === 'sent'
                      ? `Email Sent (${entry.language?.toUpperCase()})`
                      : entry.status === 'failed'
                      ? 'Email Failed'
                      : entry.status === 'skipped_no_email'
                      ? 'Skipped (No Email)'
                      : 'PDF Statement';
                  const statusClass =
                    entry.status === 'failed' || entry.status === 'skipped_no_email'
                      ? 'text-[#B42318]'
                      : entry.status === 'sent'
                      ? 'text-[#214F38]'
                      : 'text-[#646B66]';
                  return (
                    <tr key={entry.id} className="hover:bg-[#F7F9F5]">
                      <td className="whitespace-nowrap px-5 py-2.5 text-xs text-[#646B66]">
                        {formatShortDate(entry.date)}
                      </td>
                      <td className="px-4 py-2.5 text-xs font-medium text-[#1C2923]">
                        {entry.customerName}
                        {entry.customerEmail && (
                          <p className="font-normal text-[11px] text-[#646B66]">
                            {entry.customerEmail}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-[#646B66] sm:table-cell">
                        {entry.statementNumber}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-2.5 text-xs font-medium ${statusClass}`}
                        title={entry.errorMessage || ''}
                      >
                        {statusLabel}
                      </td>
                      <td className="whitespace-nowrap px-5 py-2.5 text-right text-xs font-medium text-[#1C2923] tabular-nums">
                        {formatINR(entry.amountDue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        </section>
      )}
    </div>
  );
}
