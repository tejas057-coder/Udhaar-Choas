import cron from 'node-cron';
import { generateStatementPdfBuffer } from '../utils/pdfStatement.js';
import { buildEmailSubject, sendPaymentReminderEmail } from './emailService.js';

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function diffDaysFromToday(dateStr) {
  if (!dateStr) return 0;
  const target = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(target.getTime())) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
  return Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
}

export function computeServerSummary(transactions = []) {
  const sorted = [...transactions].sort(
    (a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || '')
  );

  let totalUdhaar = 0;
  let totalPaid = 0;
  const udhaarEntries = [];

  for (const t of sorted) {
    const amt = Number(t.amount) || 0;
    if (t.type === 'udhaar') {
      totalUdhaar += amt;
      udhaarEntries.push({
        date: t.date,
        dueDate: t.dueDate || t.date,
        remaining: amt,
      });
    } else {
      totalPaid += amt;
    }
  }

  let pool = totalPaid;
  for (const e of udhaarEntries) {
    if (pool <= 0) break;
    const applied = Math.min(e.remaining, pool);
    e.remaining -= applied;
    pool -= applied;
  }

  const unpaid = udhaarEntries.filter((e) => e.remaining > 0.01);
  const balance = Math.max(0, Number((totalUdhaar - totalPaid).toFixed(2)));
  let maxOverdueDays = 0;
  let nextDueDate = null;
  let earliestUnpaidDate = null;

  for (const e of unpaid) {
    const overdue = diffDaysFromToday(e.dueDate);
    if (overdue > maxOverdueDays) maxOverdueDays = overdue;
    if (!nextDueDate || e.dueDate < nextDueDate) nextDueDate = e.dueDate;
    if (!earliestUnpaidDate || e.date < earliestUnpaidDate) earliestUnpaidDate = e.date;
  }

  return {
    totalUdhaar: Number(totalUdhaar.toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    balance,
    maxOverdueDays,
    nextDueDate,
    earliestUnpaidDate,
  };
}

export function makeStatementNumber(customerId = '') {
  const datePart = todayISO().replace(/-/g, '');
  const suffix = String(customerId).slice(-4).toUpperCase().padStart(4, 'X');
  return `UE-STMT-${datePart}-${suffix}`;
}

export function buildReminderBody({ customer, summary, shopProfile, statementNumber, language }) {
  const name = customer.name || 'Ji';
  const amount = `₹${new Intl.NumberFormat('en-IN').format(summary.balance)}`;
  const store = shopProfile?.name || 'UdhaarEase Store';
  const upi = shopProfile?.upiId ? `\nUPI ID: ${shopProfile.upiId}` : '';

  if (language === 'hi') {
    return `नमस्ते ${name} जी,\n\n${store} की ओर से विनम्र निवेदन है। आपके खाते में ${amount} की राशि ${summary.maxOverdueDays} दिन से बकाया है (Ref: ${statementNumber})। कृपया अपनी सुविधा अनुसार जल्द ही भुगतान करें। आपका विवरण PDF रूप में संलग्न है।${upi}\n\nयदि आपने भुगतान कर दिया है, तो कृपया इस संदेश को नज़रअंदाज़ करें। धन्यवाद!`;
  }
  if (language === 'mr') {
    return `नमस्कार ${name} जी,\n\n${store} कडून नम्र विनंती. आपल्या खात्यावर ${amount} ची रक्कम ${summary.maxOverdueDays} दिवसांपासून प्रलंबित आहे (Ref: ${statementNumber}). कृपया आपल्या सोयीनुसार पेमेंट करावे. तपशीलवार PDF स्टेटमेंट जोडले आहे.${upi}\n\nआपण आधीच पेमेंट केले असल्यास, कृपया या संदेशाकडे दुर्लक्ष करा. धन्यवाद!`;
  }
  return `Hello ${name} ji,\n\nThis is a polite payment reminder from ${store}. Your outstanding udhaar balance of ${amount} is overdue by ${summary.maxOverdueDays} day${summary.maxOverdueDays === 1 ? '' : 's'} (Ref: ${statementNumber}). Please find the attached PDF statement for full details.${upi}\n\nIf you have already paid, please ignore this message. Thank you!`;
}

/**
 * Starts the daily automated 30-day overdue email reminder scheduler (runs at 10:00 AM daily).
 */
export function startEmailReminderScheduler(getSnapshot, recordLog) {
  const runSweep = async () => {
    try {
      const today = todayISO();
      const { shopProfile, customers, transactions, reminderHistory } = await getSnapshot();
      const sentToday = new Set(
        reminderHistory
          .filter(
            (r) =>
              r.date === today &&
              r.status === 'sent' &&
              (r.channel === 'email_auto' || r.channel === 'email_manual')
          )
          .map((r) => r.customerId)
      );

      for (const customer of customers) {
        if (customer.emailConsent === false) continue;
        if (sentToday.has(customer.id)) continue;

        const custTxns = transactions.filter((t) => t.customerId === customer.id);
        const summary = computeServerSummary(custTxns);

        // Exclude settled accounts and non-overdue accounts
        if (summary.balance <= 0 || summary.maxOverdueDays <= 0) continue;

        const statementNumber = makeStatementNumber(customer.id);
        const language = shopProfile?.defaultLanguage || 'en';

        if (!customer.email) {
          await recordLog({
            customerId: customer.id,
            customerName: customer.name,
            customerEmail: '',
            statementNumber,
            date: today,
            type: 'statement',
            language,
            amountDue: summary.balance,
            channel: 'email_auto',
            status: 'skipped_no_email',
            errorMessage: 'No email address saved on customer profile.',
          });
          continue;
        }

        const pdfBuffer = generateStatementPdfBuffer({
          customer,
          transactions: custTxns,
          summary,
          shopProfile,
          statementNumber,
        });

        const subject = buildEmailSubject({
          shopName: shopProfile?.name,
          statementNumber,
          language,
        });
        const bodyText = buildReminderBody({
          customer,
          summary,
          shopProfile,
          statementNumber,
          language,
        });

        const result = await sendPaymentReminderEmail({
          toEmail: customer.email,
          subject,
          bodyText,
          shopName: shopProfile?.name,
          statementNumber,
          pdfBuffer,
        });

        await recordLog({
          customerId: customer.id,
          customerName: customer.name,
          customerEmail: customer.email,
          statementNumber,
          date: today,
          type: 'statement',
          language,
          amountDue: summary.balance,
          channel: 'email_auto',
          status: result.ok ? 'sent' : 'failed',
          messageId: result.messageId || null,
          errorMessage: result.error || '',
        });
      }
    } catch (err) {
      console.error('Daily email reminder scheduler error:', err.message);
    }
  };

  // Schedule daily at 10:00 AM server time
  cron.schedule('0 10 * * *', runSweep);
  console.log('Automated 30-day email reminder scheduler active (daily 10:00 AM).');
}
