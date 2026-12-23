import { filterTransactionsByPeriod } from './report.js';

export function downloadTextReport(reportText, filename) {
  const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

function formatCsvValue(value) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[\u0000-\u0020]*[=+\-@]/.test(value)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

export function serializeCsvRows(rows) {
  return rows.map((row) => row.map(formatCsvValue).join(',')).join('\n');
}

export function downloadCsvReport(rows, filename) {
  const csv = serializeCsvRows(rows);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function downloadPdfReport(transactions, customers, reportType, reportName, selectedDate = '') {
  const jsPDF = window.jspdf?.jsPDF || window.jsPDF;
  if (typeof jsPDF !== 'function') {
    throw new Error('PDF library is unavailable. Check your internet connection and try again.');
  }
  const doc = new jsPDF();

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const formatAmount = (value) => Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  doc.setFontSize(16);
  doc.text('Dealer Transaction Tracker', margin, 18);

  doc.setFontSize(11);
  doc.text(`${reportType.toUpperCase()} REPORT`, margin, 27);
  doc.setFontSize(9);
  doc.text(`Generated: ${new Date().toLocaleString()}`, margin, 34);
  if (selectedDate) {
    doc.text(`Date: ${selectedDate}`, margin, 40);
  }

  const filteredTransactions = filterTransactionsByPeriod(transactions, reportType, new Date(), selectedDate);
  const totals = filteredTransactions.reduce((summary, tx) => {
    const amount = Number(tx.amount || 0);
    if (tx.type === 'Give') summary.totalGiven += amount;
    else summary.totalReceived += amount;
    return summary;
  }, { totalGiven: 0, totalReceived: 0 });

  const summaryY = selectedDate ? 49 : 43;
  const summaryItems = [
    ['Transactions', String(filteredTransactions.length)],
    ['Given (INR)', formatAmount(totals.totalGiven)],
    ['Received (INR)', formatAmount(totals.totalReceived)],
    ['Balance (INR)', formatAmount(totals.totalGiven - totals.totalReceived)],
  ];
  const summaryWidth = (pageWidth - margin * 2) / summaryItems.length;
  summaryItems.forEach(([label, value], index) => {
    const x = margin + index * summaryWidth;
    doc.setFontSize(8);
    doc.text(label, x, summaryY);
    doc.setFontSize(11);
    doc.text(value, x, summaryY + 7);
  });

  const tableData = filteredTransactions.map((tx) => {
    const customer = customers.find((c) => c.id === tx.customerId);
    return [
      tx.date,
      customer?.name || 'Unknown',
      tx.type,
      `INR ${formatAmount(tx.amount)}`,
      tx.description || '-'
    ];
  });

  if (typeof doc.autoTable === 'function') {
    doc.autoTable({
      head: [['Date', 'Customer', 'Type', 'Amount', 'Description']],
      body: tableData,
      startY: summaryY + 15,
      margin: { top: 14, right: margin, bottom: 18, left: margin },
      theme: 'striped',
      styles: {
        fontSize: 8,
        cellPadding: 2.5,
        overflow: 'linebreak',
        valign: 'middle',
      },
      headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [239, 246, 255] },
      columnStyles: {
        0: { cellWidth: 27 },
        1: { cellWidth: 38 },
        2: { cellWidth: 20 },
        3: { cellWidth: 35, halign: 'right' },
        4: { cellWidth: 'auto' },
      },
      didDrawPage: () => {
        const pageNumber = doc.internal.getNumberOfPages();
        doc.setFontSize(8);
        doc.text(
          `Dealer Transaction Tracker  |  Page ${pageNumber}`,
          pageWidth - margin,
          pageHeight - 7,
          { align: 'right' },
        );
      },
    });
  } else {
    let yPos = summaryY + 15;
    const fallbackRows = [['Date', 'Customer', 'Type', 'Amount', 'Description'], ...tableData];
    fallbackRows.forEach((row, index) => {
      const wrapped = doc.splitTextToSize(
        row.map((value) => String(value)).join('  |  '),
        pageWidth - margin * 2,
      );
      if (yPos + wrapped.length * 4 > pageHeight - 15) {
        doc.addPage();
        yPos = margin;
      }
      doc.setFontSize(index === 0 ? 9 : 8);
      doc.text(wrapped, margin, yPos);
      yPos += wrapped.length * 4 + 3;
    });
  }

  doc.save(`${reportName}.pdf`);
}
