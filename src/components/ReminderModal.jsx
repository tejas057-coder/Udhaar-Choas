import {Button} from './UI';
import { useState, useEffect, useMemo } from 'react';
import { Copy, Check, Mail, AlertCircle, FileDown, Info } from 'lucide-react';
import Modal from './Modal';
import {
  generateReminderMessage,
  generateStatementNumber,
} from '../utils/ledger';
import { downloadStatementPDF } from './pdfDownloads';
import { formatINR, todayISO } from '../utils/format';

const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिन्दी (Hindi)' },
  { id: 'mr', label: 'मराठी (Marathi)' },
];

export default function ReminderModal({
  isOpen,
  onClose,
  customer,
  shopProfile,
  emailConfigured = false,
  reminderHistory = [],
  onToggleConsent,
  onLogReminder,
  onSendEmailReminder,
  onSaveCustomerEmail,
}) {
  const [language, setLanguage] = useState(shopProfile?.defaultLanguage || 'en');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [sending, setSending] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [actionError, setActionError] = useState('');

  const statementNumber = useMemo(
    () => (customer ? generateStatementNumber(customer.id) : ''),
    [customer]
  );

  const alreadySentToday = useMemo(() => {
    if (!customer) return false;
    const today = todayISO();
    return reminderHistory.some(
      (r) =>
        r.customerId === customer.id &&
        r.date === today &&
        r.status === 'sent' &&
        (r.channel === 'email_manual' || r.channel === 'email_auto')
    );
  }, [customer, reminderHistory]);

  useEffect(() => {
    if (isOpen && customer) {
      setRecipientEmail(customer.email || '');
      setMessage(
        generateReminderMessage({
          customer,
          shopName: shopProfile?.name,
          language,
          statementNumber,
          upiId: shopProfile?.upiId || '',
        })
      );
      setCopied(false);
      setActionError('');
    }
  }, [isOpen, customer, shopProfile, language, statementNumber]);

  useEffect(() => {
    if (isOpen && shopProfile?.defaultLanguage) {
      setLanguage(shopProfile.defaultLanguage);
    }
  }, [isOpen, shopProfile?.defaultLanguage]);

  if (!customer) return null;

  const trimmedEmail = recipientEmail.trim().toLowerCase();
  const hasEmail = Boolean(trimmedEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail));
  const emailChanged = trimmedEmail !== (customer.email || '').trim().toLowerCase();
  const hasConsent = customer.emailConsent !== false;

  const handleSaveEmailInline = async () => {
    if (!hasEmail || !onSaveCustomerEmail) return;
    setSavingEmail(true);
    setActionError('');
    try {
      await onSaveCustomerEmail(customer, trimmedEmail);
    } catch (err) {
      setActionError(err.message || 'Could not save email address.');
    } finally {
      setSavingEmail(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement('textarea');
      el.value = message;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadPDF = async () => {
    setDownloading(true);
    setActionError('');
    try {
      await downloadStatementPDF({ customer, shopProfile, statementNumber });
      onLogReminder({
        customerId: customer.id,
        customerName: customer.name,
        customerEmail: customer.email || '',
        statementNumber,
        type: 'statement',
        language,
        amountDue: customer.balance,
        channel: 'pdf_download',
        status: 'downloaded',
      });
    } catch {
      setActionError('Could not generate the PDF statement. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const handleSendEmail = async () => {
    if (!hasEmail || !hasConsent || customer.balance <= 0) return;
    setSending(true);
    setActionError('');
    try {
      if (emailChanged && onSaveCustomerEmail) {
        await onSaveCustomerEmail(customer, trimmedEmail);
      }
      await onSendEmailReminder({
        customerId: customer.id,
        language,
        messageBody: message,
        statementNumber,
      });
      onClose();
    } catch (err) {
      setActionError(err.message || 'Failed to send email reminder.');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Send Email Reminder"
      subtitle={`Statement ${statementNumber} · ${customer.name}`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        {/* Summary strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E9EDE6] bg-[#F5F6F1] px-4 py-3">
          <div>
            <p className="text-sm font-medium text-[#1C2923]">{customer.name}</p>
            <p className="text-xs text-[#646B66]">
              {hasEmail ? customer.email : 'No email address saved'}
            </p>
            {customer.priorityReason && (
              <p className="mt-1 text-[11px] font-medium text-[#646B66]">
                {customer.priorityReason}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs text-[#646B66]">Outstanding Balance</p>
            <p className="text-base font-semibold text-[#B42318] tabular-nums">
              {formatINR(customer.balance)}
            </p>
          </div>
        </div>

        {/* Duplicate reminder protection notice */}
        {alreadySentToday && (
          <div className="flex items-start gap-2 rounded-md border border-[#FDE4B8] bg-[#FEF7EC] px-3 py-2.5 text-xs text-[#9A5B13]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              An email reminder was already sent to {customer.name} today.
            </p>
          </div>
        )}

        {/* Separate Recipient Email Input */}
        <div>
          <label htmlFor="reminder-email" className="block text-xs font-medium text-[#646B66]">
            Recipient Email Address
          </label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="reminder-email"
              type="email"
              value={recipientEmail}
              onChange={(e) => {
                setRecipientEmail(e.target.value);
                if (actionError) setActionError('');
              }}
              placeholder="e.g. customer@gmail.com"
              className="flex-1 rounded-md border border-[#DDE3D9] bg-white px-3 py-2 text-sm text-[#1C2923] outline-none placeholder:text-[#9AA09C] focus:border-[#214F38]"
            />
            {emailChanged && hasEmail && (
              <Button
                type="button"
                disabled={savingEmail}
                onClick={handleSaveEmailInline}
                className="rounded-md border border-[#C9DDD4] bg-[#EDF4E8] px-3 py-2 text-xs font-medium text-[#214F38] hover:bg-[#DDE9E3] disabled:opacity-50"
              >
                {savingEmail ? 'Saving…' : 'Save'}
              </Button>
            )}
          </div>
          {!hasEmail && (
            <p className="mt-1 text-xs text-[#B42318]">
              Enter a valid email address above to send the PDF reminder.
            </p>
          )}
        </div>

        {!emailConfigured && (
          <div className="flex items-start gap-2 rounded-md border border-[#DDE3D9] bg-[#F5F6F1] px-3 py-2 text-[11px] text-[#646B66]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#214F38]" />
            <p>
              Email delivery is not configured. You can still download a PDF statement.
              </p>
          </div>
        )}

        {/* Language selector */}
        <div>
          <span className="block text-xs font-medium text-[#646B66]">Reminder Language</span>
          <div className="mt-1.5 grid grid-cols-3 rounded-md border border-[#DDE3D9] bg-[#F5F6F1] p-1">
            {LANGUAGES.map((lang) => (
              <Button
                key={lang.id}
                type="button"
                onClick={() => setLanguage(lang.id)}
                className={`rounded py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                  language === lang.id
                    ? 'bg-white text-[#214F38] shadow-xs'
                    : 'text-[#646B66] hover:text-[#1C2923]'
                }`}
              >
                {lang.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Editable message preview */}
        <div>
          <label htmlFor="reminder-message" className="block text-xs font-medium text-[#646B66]">
            Message · PDF statement attached
          </label>
          <textarea
            id="reminder-message"
            rows={7}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-[#DDE3D9] bg-white px-3.5 py-2.5 text-sm leading-relaxed text-[#1C2923] outline-none focus:border-[#214F38]"
          />
        </div>

        {/* Customer Email Consent */}
        <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#E9EDE6] bg-[#F7F9F5] px-3 py-2.5 text-xs text-[#1C2923]">
          <input
            type="checkbox"
            checked={hasConsent}
            onChange={(e) => onToggleConsent(customer.id, e.target.checked)}
            className="mt-0.5 h-3.5 w-3.5 accent-[#214F38]"
          />
          <span>
            Customer agrees to receive automated 30-day email payment reminders.
          </span>
        </label>

        {actionError && (
          <div className="rounded-md border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-xs font-medium text-[#B42318]">
            {actionError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E9EDE6] pt-4">
          <Button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPDF}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#C9DDD4] bg-[#EDF4E8] px-3 py-2 text-xs font-medium text-[#214F38] transition-colors hover:bg-[#DDE9E3] disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            {downloading ? 'Generating…' : 'Statement PDF'}
          </Button>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DDE3D9] bg-white px-3 py-2 text-xs font-medium text-[#1C2923] transition-colors hover:bg-[#F5F6F1]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#214F38]" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </Button>
            <Button
              type="button"
              disabled={!hasEmail || !hasConsent || customer.balance <= 0 || sending}
              onClick={handleSendEmail}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#214F38] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#102C24] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Mail className="h-3.5 w-3.5" />
              {sending ? 'Sending…' : alreadySentToday ? 'Resend Email' : 'Send Email Reminder'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
