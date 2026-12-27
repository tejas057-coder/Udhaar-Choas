import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

const FOREST = [30, 77, 59];
const CHARCOAL = [31, 36, 33];
const MUTED = [100, 107, 102];
const BORDER = [229, 226, 220];
const OVERDUE = [180, 35, 24];
const TINT = [247, 246, 242];

function pdfINR(amount) {
  const num = Number(amount) || 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `Rs. ${formatted}`;
}

function fmtDate(dateStr) {
  if (!dateStr) return '—';
  const d = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? new Date(`${dateStr}T12:00:00`) : new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function generateStatementPdfBuffer({ customer, transactions, summary, shopProfile, statementNumber }) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Accent bar
  doc.setFillColor(...FOREST);
  doc.rect(0, 0, pageWidth, 4, 'F');

  // Minimal logo mark
  doc.setFillColor(...FOREST);
  doc.roundedRect(14, 14, 11, 11, 2, 2, 'F');
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.7);
  doc.line(17.5, 17, 22, 17);
  doc.line(17.5, 19.5, 22, 19.5);
  doc.line(17.5, 22, 20.5, 22);

  // Shop header
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...CHARCOAL);
  doc.text(shopProfile?.name || 'UdhaarEase Store', 29, 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  if (shopProfile?.address) {
    doc.text(shopProfile.address, 29, 24.5, { maxWidth: 96 });
  }
  const contact = [
    shopProfile?.phone ? `Ph: +91 ${shopProfile.phone}` : null,
    shopProfile?.upiId ? `UPI: ${shopProfile.upiId}` : null,
  ]
    .filter(Boolean)
    .join('  |  ');
  if (contact) doc.text(contact, 29, 29.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...FOREST);
  doc.text('PAYMENT DUE STATEMENT', pageWidth - 14, 18.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  doc.text(`No: ${statementNumber}`, pageWidth - 14, 24, { align: 'right' });
  doc.text(`Issued: ${fmtDate(new Date().toISOString().slice(0, 10))}`, pageWidth - 14, 28.5, { align: 'right' });

  doc.setDrawColor(...BORDER);
  doc.line(14, 35, pageWidth - 14, 35);

  // Bill-to box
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
  doc.setFontSize(8.5);
  doc.setTextColor(...MUTED);
  const custContact = [customer.phone ? `+91 ${customer.phone}` : null, customer.email || null]
    .filter(Boolean)
    .join('  |  ');
  doc.text(custContact || 'Contact not provided', 19, 58.5, { maxWidth: 94 });
  if (customer.address) doc.text(customer.address, 19, 63, { maxWidth: 94 });

  doc.setTextColor(...CHARCOAL);
  doc.text(`Udhaar Date: ${fmtDate(summary.earliestUnpaidDate)}`, 120, 53);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...(summary.maxOverdueDays > 0 ? OVERDUE : CHARCOAL));
  doc.text(
    `Due Date: ${fmtDate(summary.nextDueDate)}${
      summary.maxOverdueDays > 0 ? ` (${summary.maxOverdueDays}d overdue)` : ''
    }`,
    120,
    58.5
  );

  // Transaction table
  let running = 0;
  const rows = [...transactions]
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''))
    .map((t) => {
      const amt = Number(t.amount) || 0;
      running += t.type === 'udhaar' ? amt : -amt;
      return [
        fmtDate(t.date),
        t.note || (t.type === 'udhaar' ? 'Credit / Udhaar entry' : 'Payment received'),
        t.type === 'udhaar' ? 'Udhaar' : 'Payment',
        t.type === 'udhaar' ? pdfINR(amt) : '-',
        t.type === 'payment' ? pdfINR(amt) : '-',
        pdfINR(Math.max(0, running)),
      ];
    });

  autoTable(doc, {
    startY: 73,
    head: [['Date', 'Description', 'Type', 'Debit', 'Credit', 'Balance']],
    body: rows.length > 0 ? rows : [['—', 'No transactions', '—', '—', '—', '—']],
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

  const finalY = Math.min((doc.lastAutoTable?.finalY || 120) + 8, 230);
  const sumX = pageWidth - 84;
  doc.setFillColor(...TINT);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(sumX, finalY, 70, 38, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...MUTED);
  doc.text('Original Udhaar Total', sumX + 5, finalY + 10);
  doc.setTextColor(...CHARCOAL);
  doc.text(pdfINR(summary.totalUdhaar), sumX + 65, finalY + 10, { align: 'right' });

  doc.setTextColor(...MUTED);
  doc.text('Payments Received', sumX + 5, finalY + 18);
  doc.setTextColor(...FOREST);
  doc.text(`- ${pdfINR(summary.totalPaid)}`, sumX + 65, finalY + 18, { align: 'right' });

  doc.setDrawColor(...BORDER);
  doc.line(sumX + 5, finalY + 23, sumX + 65, finalY + 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...CHARCOAL);
  doc.text('Outstanding Due', sumX + 5, finalY + 31.5);
  doc.setTextColor(...(summary.maxOverdueDays > 0 ? OVERDUE : CHARCOAL));
  doc.text(pdfINR(summary.balance), sumX + 65, finalY + 31.5, { align: 'right' });

  // Footer
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setDrawColor(...BORDER);
  doc.line(14, pageHeight - 18, pageWidth - 14, pageHeight - 18);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(
    'Generated via UdhaarEase Digital Ledger. Please ignore if payment has already been made.',
    14,
    pageHeight - 12
  );

  return Buffer.from(doc.output('arraybuffer'));
}
