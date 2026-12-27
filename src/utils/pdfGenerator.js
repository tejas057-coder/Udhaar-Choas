import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import { formatDate, formatPhoneDisplay, todayISO } from './format';

const FOREST = [30, 77, 59]; // #1E4D3B
const CHARCOAL = [31, 36, 33]; // #1F2421
const MUTED = [100, 107, 102]; // #646B66
const BORDER = [229, 226, 220]; // #E5E2DC
const OVERDUE = [180, 35, 24]; // #B42318
const TINT = [247, 246, 242]; // #F7F6F2

// jsPDF default Helvetica does not support ₹ glyph reliably, so format cleanly as "Rs. 1,250"
function pdfINR(amount) {
  const num = Number(amount) || 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `Rs. ${formatted}`;
}

function drawBrandHeader(doc, shopProfile, docTitle, docNumber) {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Top subtle accent bar
  doc.setFillColor(...FOREST);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Minimal geometric logo mark (ledger icon)
  doc.setFillColor(...FOREST);
  doc.roundedRect(14, 14, 11, 11, 2, 2, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.7);
  doc.line(17.5, 17, 22, 17);
  doc.line(17.5, 19.5, 22, 19.5);
  doc.line(17.5, 22, 20.5, 22);

  // Shop name & contact
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...CHARCOAL);
  doc.text(shopProfile?.name || 'UdhaarEase Store', 29, 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  if (shopProfile?.address) {
    doc.text(shopProfile.address, 29, 24.5, { maxWidth: 98 });
  }
  const contactLine = [
    shopProfile?.phone ? `Ph: ${formatPhoneDisplay(shopProfile.phone)}` : null,
    shopProfile?.upiId ? `UPI: ${shopProfile.upiId}` : null,
  ]
    .filter(Boolean)
    .join('  |  ');
  if (contactLine) {
    doc.text(contactLine, 29, 29.5);
  }

  // Right document title & number
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...FOREST);
  doc.text(docTitle, pageWidth - 14, 18.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(`No: ${docNumber}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Issued: ${formatDate(todayISO())}`, pageWidth - 14, 28.5, { align: 'right' });

  // Divider line
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.line(14, 35, pageWidth - 14, 35);
}

async function generateUpiQrDataUrl({ upiId, shopName, amount, note }) {
  if (!upiId || !upiId.includes('@')) return null;
  const params = new URLSearchParams({
    pa: upiId.trim(),
    pn: (shopName || 'UdhaarEase Store').trim(),
    am: String(Number(amount || 0).toFixed(2)),
    cu: 'INR',
    tn: note || 'Udhaar Payment',
  });
  const uri = `upi://pay?${params.toString()}`;
  try {
    return await QRCode.toDataURL(uri, {
      margin: 1,
      width: 240,
      color: { dark: '#1F2421', light: '#FFFFFF' },
    });
  } catch {
    return null;
  }
}

function drawFooter(doc, noteText) {
  const pageHeight = doc.internal.pageSize.getHeight();
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(14, pageHeight - 18, pageWidth - 14, pageHeight - 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(
    noteText || 'Generated via UdhaarEase Digital Ledger. Please ignore if already paid.',
    14,
    pageHeight - 12
  );
  doc.text('Thank you for your business.', pageWidth - 14, pageHeight - 12, {
    align: 'right',
  });
}

/**
 * Generates and downloads a professional A4 Payment Due Statement PDF
 * with itemized transaction history and scannable UPI QR code.
 */
export async function downloadStatementPDF({ customer, shopProfile, statementNumber }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  drawBrandHeader(doc, shopProfile, 'PAYMENT DUE STATEMENT', statementNumber);

  // Bill-to / Dates box
  doc.setFillColor(...TINT);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(14, 41, pageWidth - 28, 25, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text('BILL TO', 19, 47);
  doc.text('PAYMENT DATES', 120, 47);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...CHARCOAL);
  doc.text(customer.name, 19, 53);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text(customer.phone ? formatPhoneDisplay(customer.phone) : 'Mobile not provided', 19, 58.5);
  if (customer.address) {
    doc.text(customer.address, 19, 63, { maxWidth: 92 });
  }

  doc.setFontSize(8.5);
  doc.setTextColor(...CHARCOAL);
  doc.text(
    `Udhaar Date: ${formatDate(customer.earliestUnpaidUdhaarDate || customer.lastTxnDate)}`,
    120,
    53
  );
  doc.setTextColor(...(customer.isOverdue ? OVERDUE : CHARCOAL));
  doc.setFont('helvetica', 'bold');
  doc.text(
    `Due Date: ${formatDate(customer.nextDueDate)}${
      customer.maxOverdueDays > 0 ? ` (${customer.maxOverdueDays}d overdue)` : ''
    }`,
    120,
    58.5
  );

  // Transaction History Table (chronological ascending)
  const chronological = [...(customer.transactions || [])].reverse();
  const tableRows = chronological.map((txn) => [
    formatDate(txn.date),
    txn.note || (txn.type === 'udhaar' ? 'Credit / Udhaar entry' : 'Payment received'),
    txn.type === 'udhaar' ? 'Udhaar' : 'Payment',
    txn.type === 'udhaar' ? pdfINR(txn.amount) : '-',
    txn.type === 'payment' ? pdfINR(txn.amount) : '-',
    pdfINR(Math.max(0, txn.runningBalance)),
  ]);

  autoTable(doc, {
    startY: 73,
    head: [['Date', 'Description', 'Type', 'Debit', 'Credit', 'Balance']],
    body: tableRows.length > 0 ? tableRows : [['—', 'No transactions', '—', '—', '—', '—']],
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 3,
      textColor: CHARCOAL,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: TINT,
      textColor: MUTED,
      fontStyle: 'bold',
      fontSize: 8,
      lineWidth: 0.3,
    },
    columnStyles: {
      0: { cellWidth: 25 },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 20 },
      3: { cellWidth: 26, halign: 'right' },
      4: { cellWidth: 26, halign: 'right' },
      5: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14 },
  });

  let finalY = (doc.lastAutoTable?.finalY || 120) + 8;
  if (finalY > 220) {
    doc.addPage();
    finalY = 20;
  }

  // Left: UPI QR Code (if configured & balance > 0)
  if (shopProfile?.upiId && customer.balance > 0) {
    const qrDataUrl = await generateUpiQrDataUrl({
      upiId: shopProfile.upiId,
      shopName: shopProfile.name,
      amount: customer.balance,
      note: statementNumber,
    });
    if (qrDataUrl) {
      doc.setDrawColor(...BORDER);
      doc.roundedRect(14, finalY, 72, 39, 1.5, 1.5, 'S');
      doc.addImage(qrDataUrl, 'PNG', 17, finalY + 3, 33, 33);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...CHARCOAL);
      doc.text('Scan to Pay via UPI', 52, finalY + 13);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...MUTED);
      doc.text(shopProfile.upiId, 52, finalY + 19, { maxWidth: 32 });
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...FOREST);
      doc.text(pdfINR(customer.balance), 52, finalY + 26);
    }
  }

  // Right: Summary Box
  const sumX = pageWidth - 84;
  doc.setFillColor(...TINT);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(sumX, finalY, 70, 39, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text('Original Udhaar Total', sumX + 5, finalY + 10);
  doc.setTextColor(...CHARCOAL);
  doc.text(pdfINR(customer.totalUdhaar), sumX + 65, finalY + 10, { align: 'right' });

  doc.setTextColor(...MUTED);
  doc.text('Payments Received', sumX + 5, finalY + 18);
  doc.setTextColor(...FOREST);
  doc.text(`- ${pdfINR(customer.totalPaid)}`, sumX + 65, finalY + 18, { align: 'right' });

  doc.setDrawColor(...BORDER);
  doc.line(sumX + 5, finalY + 23, sumX + 65, finalY + 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...CHARCOAL);
  doc.text('Outstanding Due', sumX + 5, finalY + 32);
  doc.setTextColor(...(customer.isOverdue ? OVERDUE : CHARCOAL));
  doc.text(pdfINR(customer.balance), sumX + 65, finalY + 32, { align: 'right' });

  drawFooter(
    doc,
    'This is a computer-generated udhaar statement. Please ignore if payment has already been made.'
  );

  const safeName = customer.name.replace(/[^a-z0-9]/gi, '_').slice(0, 24);
  doc.save(`${statementNumber}_${safeName}.pdf`);
}

/**
 * Generates and downloads an actual Payment Receipt PDF ONLY for recorded payments.
 */
export function downloadReceiptPDF({ customer, transaction, shopProfile, receiptNumber }) {
  if (!transaction || transaction.type !== 'payment') return;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  drawBrandHeader(doc, shopProfile, 'PAYMENT RECEIPT', receiptNumber);

  // Confirmation strip
  doc.setFillColor(237, 243, 240); // #EDF3F0
  doc.setDrawColor(201, 221, 212);
  doc.roundedRect(14, 42, pageWidth - 28, 16, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...FOREST);
  doc.text(`Payment Received: ${pdfINR(transaction.amount)}`, 19, 51.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Date: ${formatDate(transaction.date)}`, pageWidth - 19, 51.5, { align: 'right' });

  // Details table
  autoTable(doc, {
    startY: 66,
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 9.5,
      cellPadding: 4.5,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: 60, textColor: MUTED, fontStyle: 'bold' },
      1: { cellWidth: 'auto', textColor: CHARCOAL },
    },
    body: [
      ['Receipt Number', receiptNumber],
      ['Received From', customer.name],
      ['Mobile Number', customer.phone ? formatPhoneDisplay(customer.phone) : '—'],
      ['Payment Date', formatDate(transaction.date)],
      ['Amount Paid', pdfINR(transaction.amount)],
      ['Payment Note', transaction.note || 'Payment received towards udhaar balance'],
      ['Remaining Balance', pdfINR(customer.balance)],
      ['Account Status', customer.balance === 0 ? 'Fully Settled' : 'Balance Pending'],
    ],
    margin: { left: 14, right: 14 },
  });

  drawFooter(
    doc,
    'Thank you for your payment. Keep this receipt for your records.'
  );

  const safeName = customer.name.replace(/[^a-z0-9]/gi, '_').slice(0, 24);
  doc.save(`${receiptNumber}_${safeName}.pdf`);
}
