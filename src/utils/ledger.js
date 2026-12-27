import { diffDaysFromToday, formatDate, formatINR } from './format.js';

/**
 * Computes per-customer ledger metrics using FIFO allocation of payments
 * against udhaar entries so unpaid due dates and overdue amounts are accurate.
 */
export function computeCustomerSummary(customer, transactions) {
  const customerTxns = transactions
    .filter((t) => t.customerId === customer.id)
    .sort((a, b) => {
      const dateCmp = a.date.localeCompare(b.date);
      if (dateCmp !== 0) return dateCmp;
      return (a.createdAt || '').localeCompare(b.createdAt || '');
    });

  let totalUdhaar = 0;
  let totalPaid = 0;
  let runningBalance = 0;
  const udhaarEntries = [];

  const historyWithBalance = customerTxns.map((txn) => {
    const amt = Number(txn.amount) || 0;
    if (txn.type === 'udhaar') {
      totalUdhaar += amt;
      runningBalance += amt;
      udhaarEntries.push({
        id: txn.id,
        date: txn.date,
        dueDate: txn.dueDate || txn.date,
        amount: amt,
        remaining: amt,
      });
    } else {
      totalPaid += amt;
      runningBalance -= amt;
    }
    return {
      ...txn,
      amount: amt,
      runningBalance,
    };
  });

  // FIFO allocate payments to earliest udhaar entries
  let paymentPool = totalPaid;
  for (const entry of udhaarEntries) {
    if (paymentPool <= 0) break;
    const applied = Math.min(entry.remaining, paymentPool);
    entry.remaining -= applied;
    paymentPool -= applied;
  }

  const unpaidEntries = udhaarEntries.filter((e) => e.remaining > 0.01);
  const unpaidUdhaarIds = new Set(unpaidEntries.map((e) => e.id));
  const balance = Math.max(0, Number((totalUdhaar - totalPaid).toFixed(2)));
  const advanceBalance = totalPaid > totalUdhaar ? Number((totalPaid - totalUdhaar).toFixed(2)) : 0;

  let overdueAmount = 0;
  let maxOverdueDays = 0;
  let nextDueDate = null;
  let earliestUnpaidUdhaarDate = null;

  for (const entry of unpaidEntries) {
    const daysPastDue = diffDaysFromToday(entry.dueDate);
    if (daysPastDue > 0) {
      overdueAmount += entry.remaining;
      if (daysPastDue > maxOverdueDays) {
        maxOverdueDays = daysPastDue;
      }
    }
    if (!nextDueDate || entry.dueDate < nextDueDate) {
      nextDueDate = entry.dueDate;
    }
    if (!earliestUnpaidUdhaarDate || entry.date < earliestUnpaidUdhaarDate) {
      earliestUnpaidUdhaarDate = entry.date;
    }
  }

  overdueAmount = Number(overdueAmount.toFixed(2));
  const isOverdue = balance > 0 && overdueAmount > 0;
  const isSettled = balance === 0;

  // Compute rule-based Smart Payment Recovery priority with explicit reason
  let priority = 'none';
  let priorityScore = 0;
  let priorityReason = '';

  if (balance > 0) {
    priorityScore = maxOverdueDays * 3 + Math.min(balance / 200, 40);
    const daysToDue = nextDueDate ? -diffDaysFromToday(nextDueDate) : null;

    if (maxOverdueDays >= 15) {
      priority = 'high';
      priorityReason = `Overdue ${maxOverdueDays} days (15+ days late)`;
    } else if (maxOverdueDays >= 7 && balance >= 2000) {
      priority = 'high';
      priorityReason = `${formatINR(balance)} due & ${maxOverdueDays} days overdue`;
    } else if (maxOverdueDays > 0 && balance >= 5000) {
      priority = 'high';
      priorityReason = `Large balance (${formatINR(balance)}) past due`;
    } else if (maxOverdueDays >= 1) {
      priority = 'medium';
      priorityReason = `${maxOverdueDays} day${maxOverdueDays === 1 ? '' : 's'} past due date`;
    } else if (daysToDue !== null && daysToDue <= 3 && balance >= 1500) {
      priority = 'medium';
      priorityReason =
        daysToDue <= 0
          ? `Due today (${formatINR(balance)})`
          : `Due in ${daysToDue} day${daysToDue === 1 ? '' : 's'} (${formatINR(balance)})`;
    } else {
      priority = 'low';
      priorityReason =
        daysToDue !== null && daysToDue > 0
          ? `Not overdue — due in ${daysToDue} day${daysToDue === 1 ? '' : 's'}`
          : 'Current balance, no overdue entries';
    }
  }

  const lastTxnDate = customerTxns.length > 0 ? customerTxns[customerTxns.length - 1].date : null;

  return {
    ...customer,
    totalUdhaar: Number(totalUdhaar.toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    balance,
    advanceBalance,
    overdueAmount,
    maxOverdueDays,
    nextDueDate,
    earliestUnpaidUdhaarDate,
    isOverdue,
    isSettled,
    unpaidUdhaarIds,
    priority,
    priorityScore: Number(priorityScore.toFixed(1)),
    priorityReason,
    transactionCount: customerTxns.length,
    lastTxnDate,
    transactions: historyWithBalance.reverse(), // newest first for display
  };
}

export function computeDashboardStats(customerSummaries, transactions) {
  let totalOutstanding = 0;
  let totalCollected = 0;
  let overdueAmount = 0;
  let overdueCustomers = 0;
  let activeDueCustomers = 0;
  let paymentCount = 0;

  for (const c of customerSummaries) {
    totalOutstanding += c.balance;
    overdueAmount += c.overdueAmount;
    if (c.balance > 0) activeDueCustomers += 1;
    if (c.isOverdue) overdueCustomers += 1;
  }

  for (const t of transactions) {
    if (t.type === 'payment') {
      totalCollected += Number(t.amount) || 0;
      paymentCount += 1;
    }
  }

  return {
    totalOutstanding: Number(totalOutstanding.toFixed(2)),
    totalCollected: Number(totalCollected.toFixed(2)),
    overdueAmount: Number(overdueAmount.toFixed(2)),
    customerCount: customerSummaries.length,
    activeDueCustomers,
    overdueCustomers,
    paymentCount,
  };
}

export function generateStatementNumber(customerId = '') {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const hash = String(customerId || '0000')
    .replace(/[^a-z0-9]/gi, '')
    .slice(-4)
    .toUpperCase()
    .padStart(4, 'X');
  return `UE-STMT-${datePart}-${hash}`;
}

export function generateReceiptNumber(txnId = '') {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = String(txnId || '0000')
    .replace(/[^a-z0-9]/gi, '')
    .slice(-4)
    .toUpperCase()
    .padStart(4, 'R');
  return `UE-RCPT-${datePart}-${suffix}`;
}

export function generateReminderMessage({
  customer,
  shopName,
  language,
  statementNumber = null,
  upiId = '',
}) {
  const name = customer.name || 'Ji';
  const amount = formatINR(customer.balance);
  const store = shopName || 'our shop';
  const dueDateText = customer.nextDueDate ? formatDate(customer.nextDueDate) : null;
  const overdueDays = customer.maxOverdueDays || 0;
  const refLineEn = statementNumber ? ` (Ref: ${statementNumber})` : '';
  const upiLineEn = upiId ? `\nUPI ID: ${upiId}` : '';
  const upiLineHi = upiId ? `\nUPI आईडी: ${upiId}` : '';
  const upiLineMr = upiId ? `\nUPI आयडी: ${upiId}` : '';

  if (language === 'hi') {
    if (overdueDays > 0) {
      return `नमस्ते ${name} जी,\n\n${store} की ओर से विनम्र निवेदन है। आपके खाते में ${amount} की राशि ${overdueDays} दिन से बकाया है${dueDateText ? ` (देय तिथि: ${dueDateText})` : ''}${refLineEn}। कृपया अपनी सुविधा अनुसार जल्द ही भुगतान करने का कष्ट करें।${upiLineHi}\n\nअगर आपने भुगतान कर दिया है, तो कृपया इस संदेश को नज़रअंदाज़ करें। धन्यवाद!`;
    }
    return `नमस्ते ${name} जी,\n\n${store} से याद दिलाना चाहते हैं कि आपके खाते में ${amount} की राशि शेष है${dueDateText ? ` (देय तिथि: ${dueDateText})` : ''}${refLineEn}। कृपया समय पर भुगतान करने में सहयोग करें।${upiLineHi}\n\nधन्यवाद!`;
  }

  if (language === 'mr') {
    if (overdueDays > 0) {
      return `नमस्कार ${name} जी,\n\n${store} कडून नम्र विनंती. आपल्या खात्यावर ${amount} ची रक्कम ${overdueDays} दिवसांपासून प्रलंबित आहे${dueDateText ? ` (देय तारीख: ${dueDateText})` : ''}${refLineEn}. कृपया आपल्या सोयीनुसार लवकरात लवकर पेमेंट करावे.${upiLineMr}\n\nआपण आधीच पेमेंट केले असल्यास, कृपया या संदेशाकडे दुर्लक्ष करा. धन्यवाद!`;
    }
    return `नमस्कार ${name} जी,\n\n${store} मधून आठवण करून देत आहोत की आपल्या खात्यावर ${amount} ची रक्कम बाकी आहे${dueDateText ? ` (देय तारीख: ${dueDateText})` : ''}${refLineEn}. कृपया वेळेवर पेमेंट करून सहकार्य करावे.${upiLineMr}\n\nधन्यवाद!`;
  }

  if (overdueDays > 0) {
    return `Hello ${name} ji,\n\nThis is a polite reminder from ${store}. Your pending udhaar balance of ${amount} is overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}${dueDateText ? ` (Due: ${dueDateText})` : ''}${refLineEn}. We would appreciate it if you could clear the payment at your earliest convenience.${upiLineEn}\n\nIf you have already paid, please ignore this message. Thank you!`;
  }
  return `Hello ${name} ji,\n\nFriendly reminder from ${store}: your current balance of ${amount} is due${dueDateText ? ` on ${dueDateText}` : ' soon'}${refLineEn}. Please let us know when you would like to settle it.${upiLineEn}\n\nThank you for your continued support!`;
}
