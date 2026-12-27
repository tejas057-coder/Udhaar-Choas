import {Button, Table, Initials} from './UI';
import { useState } from 'react';
import {
  ArrowLeft,
  Pencil,
  Trash2,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Mail,
  Phone,
  MapPin,
  Mic,
  FileDown,
} from 'lucide-react';
import ConfirmDialog from './ConfirmDialog';
import { formatDate, formatINR, formatPhoneDisplay, diffDaysFromToday } from '../utils/format';
import { generateReceiptNumber, generateStatementNumber } from '../utils/ledger';
import { downloadReceiptPDF, downloadStatementPDF } from './pdfDownloads';

export default function CustomerDetailView({
  customer,
  shopProfile,
  onBack,
  onEditCustomer,
  onDeleteCustomer,
  onOpenAddUdhaar,
  onOpenRecordPayment,
  onOpenReminder,
  onDeleteTransaction,
}) {
  const [confirmState, setConfirmState] = useState(null);

  if (!customer) return null;

  const handleDeleteCustomer = () => {
    setConfirmState({
      title: `Delete ${customer.name}?`,
      message: `This will permanently remove ${customer.name} and all ${customer.transactionCount} transaction(s).`,
      confirmLabel: 'Delete Customer',
      tone: 'danger',
      onConfirm: () => onDeleteCustomer(customer.id),
    });
  };

  const handleDeleteTxn = (txn) => {
    setConfirmState({
      title: 'Delete transaction?',
      message: `Remove this ${txn.type} entry of ${formatINR(txn.amount)}? Balances will update immediately.`,
      confirmLabel: 'Delete',
      tone: 'danger',
      onConfirm: () => onDeleteTransaction(txn.id),
    });
  };

  return (
    <div className="account space-y-5">
      {/* Back + Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#555B57] transition-colors hover:text-[#1C2923]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to customers
        </Button>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={() => onEditCustomer(customer)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE3D9] bg-white px-3 py-1.5 text-xs font-medium text-[#1C2923] hover:bg-[#F5F6F1]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            type="button"
            onClick={handleDeleteCustomer}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#FECDCA] bg-white px-3 py-1.5 text-xs font-medium text-[#B42318] hover:bg-[#FEF3F2]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {/* Customer Header Card */}
      <div className="rounded-lg border border-[#DDE3D9] bg-white p-5">
        <div className="flex flex-col gap-4">
          <div>
            <h1 className="profile-name text-xl font-semibold tracking-tight text-[#1C2923] sm:text-2xl">
              <Initials name={customer.name}/>{customer.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#646B66]">
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3.5 w-3.5" />
                {customer.email || 'No email added'}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Phone className="h-3.5 w-3.5" />
                {customer.phone ? formatPhoneDisplay(customer.phone) : 'No phone added'}
              </span>
              {customer.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {customer.address}
                </span>
              )}
            </div>
            {customer.note && (
              <p className="mt-2 text-xs text-[#646B66]">{customer.note}</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => onOpenAddUdhaar(customer.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE3D9] bg-white px-3 py-2 text-sm font-medium text-[#1C2923] hover:bg-[#F5F6F1]"
            >
              <Plus className="h-4 w-4" />
              Add Udhaar
            </Button>
            <Button
              type="button"
              onClick={() => onOpenRecordPayment(customer.id)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#214F38] px-3 py-2 text-sm font-medium text-white hover:bg-[#102C24]"
            >
              <ArrowDownLeft className="h-4 w-4" />
              Record Payment
            </Button>
            {customer.balance > 0 && (
              <>
                <Button
                  type="button"
                  onClick={() =>
                    downloadStatementPDF({
                      customer,
                      shopProfile,
                      statementNumber: generateStatementNumber(customer.id),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE3D9] bg-white px-3 py-2 text-sm font-medium text-[#1C2923] hover:bg-[#F5F6F1]"
                >
                  <FileDown className="h-4 w-4 text-[#214F38]" />
                  Statement PDF
                </Button>
                <Button
                  type="button"
                  onClick={() => onOpenReminder(customer)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#C9DDD4] bg-[#EDF4E8] px-3 py-2 text-sm font-medium text-[#214F38] hover:bg-[#DDE9E3]"
                >
                  <Mail className="h-4 w-4" />
                  Email reminder
                </Button>
              </>
            )}
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="balances mt-5 grid grid-cols-2 gap-4 border-t border-[#E9EDE6] pt-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-[#646B66]">Balance Due</p>
            <p
              className={`mt-1 text-lg font-semibold tabular-nums ${
                customer.isOverdue
                  ? 'text-[#B42318]'
                  : customer.balance > 0
                  ? 'text-[#1C2923]'
                  : 'text-[#214F38]'
              }`}
            >
              {customer.balance > 0 ? formatINR(customer.balance) : '₹0 (Settled)'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#646B66]">Total Udhaar</p>
            <p className="mt-1 text-lg font-semibold text-[#1C2923] tabular-nums">
              {formatINR(customer.totalUdhaar)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#646B66]">Total Paid</p>
            <p className="mt-1 text-lg font-semibold text-[#214F38] tabular-nums">
              {formatINR(customer.totalPaid)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#646B66]">Next Due Date</p>
            <p
              className={`mt-1 text-sm font-semibold ${
                customer.isOverdue ? 'text-[#B42318]' : 'text-[#1C2923]'
              }`}
            >
              {customer.balance === 0
                ? 'All clear'
                : customer.isOverdue
                ? `${formatDate(customer.nextDueDate)} (${customer.maxOverdueDays}d late)`
                : formatDate(customer.nextDueDate)}
            </p>
          </div>
        </div>
      </div>

      {/* Customer ledger */}
      <section className="overflow-hidden rounded-lg border border-[#DDE3D9] bg-white">
        <div className="border-b border-[#E9EDE6] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-[#1C2923]">
            Customer ledger ({customer.transactions.length})
          </h2>
        </div>

        {customer.transactions.length === 0 ? (
          <div className="px-5 py-10 text-center text-sm text-[#646B66]">
            No transactions for {customer.name} yet.
          </div>
        ) : (
          <div className="overflow-x-auto clean-scroll">
            <Table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E9EDE6] bg-[#F7F9F5] text-xs font-medium text-[#646B66]">
                  <th className="px-5 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Type & Note</th>
                  <th className="hidden px-4 py-2.5 sm:table-cell">Due Date</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5 text-right">Balance</th>
                  <th className="px-4 py-2.5 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9EDE6]">
                {customer.transactions.map((txn) => {
                  const isUdhaar = txn.type === 'udhaar';
                  const isLate =
                    isUdhaar &&
                    txn.dueDate &&
                    diffDaysFromToday(txn.dueDate) > 0 &&
                    Boolean(customer.unpaidUdhaarIds?.has(txn.id));
                  return (
                    <tr key={txn.id} className="hover:bg-[#F7F9F5]">
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-[#646B66]">
                        {formatDate(txn.date)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              isUdhaar ? 'text-[#B42318]' : 'text-[#214F38]'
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
                              className="inline-flex items-center gap-1 text-[11px] text-[#646B66]"
                              title="Added via Voice Entry"
                            >
                              <Mic className="h-3 w-3" />
                              Voice
                            </span>
                          )}
                        </div>
                        {txn.note && (
                          <p className="mt-0.5 text-xs text-[#646B66]">{txn.note}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs sm:table-cell">
                        {isUdhaar && txn.dueDate ? (
                          <span className={isLate ? 'font-medium text-[#B42318]' : 'text-[#646B66]'}>
                            {formatDate(txn.dueDate)}
                          </span>
                        ) : (
                          <span className="text-[#9AA09C]">—</span>
                        )}
                      </td>
                      <td
                        className={`whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums ${
                          isUdhaar ? 'text-[#B42318]' : 'text-[#214F38]'
                        }`}
                      >
                        {isUdhaar ? '+' : '−'}
                        {formatINR(txn.amount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-medium text-[#1C2923] tabular-nums">
                        {formatINR(Math.max(0, txn.runningBalance))}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {!isUdhaar && (
                            <Button
                              type="button"
                              onClick={() =>
                                downloadReceiptPDF({
                                  customer,
                                  transaction: txn,
                                  shopProfile,
                                  receiptNumber: generateReceiptNumber(txn.id),
                                })
                              }
                              className="inline-flex items-center gap-1 rounded border border-[#C9DDD4] bg-[#EDF4E8] px-2 py-1 text-[11px] font-medium text-[#214F38] hover:bg-[#DDE9E3]"
                              title="Download Payment Receipt PDF"
                            >
                              <FileDown className="h-3 w-3" />
                              Receipt
                            </Button>
                          )}
                          <Button
                            type="button"
                            onClick={() => handleDeleteTxn(txn)}
                            className="rounded p-1 text-[#8B908C] transition-colors hover:bg-[#FEF3F2] hover:text-[#B42318]"
                            title="Delete transaction"
                            aria-label="Delete transaction"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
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

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        tone={confirmState?.tone || 'danger'}
        onConfirm={() => confirmState?.onConfirm?.()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
