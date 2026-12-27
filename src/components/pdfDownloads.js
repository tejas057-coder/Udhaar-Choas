// Load the PDF renderer only when the shopkeeper requests a document.
export async function downloadStatementPDF(options) {
  const pdf = await import('../utils/pdfGenerator');
  return pdf.downloadStatementPDF(options);
}

export async function downloadReceiptPDF(options) {
  const pdf = await import('../utils/pdfGenerator');
  return pdf.downloadReceiptPDF(options);
}
