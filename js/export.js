export function downloadTextReport(reportText, filename) {
  const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function downloadCsvReport(rows, filename) {
  const csv = rows.map((row) => row.map((value) => `"${String(value).replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  URL.revokeObjectURL(link.href);
}

export function downloadPdfReport(transactions, customers, reportType, reportName, selectedDate = '') {
  const { jsPDF } = window;
  const doc = new jsPDF();
  
  // Set up the document
  doc.setFontSize(16);
  doc.text('Dealer Transaction Tracker - Report', 20, 20);
  
  doc.setFontSize(12);
  doc.text(`Report Type: ${reportType.toUpperCase()}`, 20, 30);
  doc.text(`Generated: ${new Date().toLocaleString()}`, 20, 40);
  if (selectedDate) {
    doc.text(`Date: ${selectedDate}`, 20, 50);
  }
  
  // Filter transactions based on report type
  let filteredTransactions = [...transactions];
  const baseDate = new Date();
  
  if (reportType === 'daily') {
    const target = selectedDate || baseDate.toISOString().slice(0, 10);
    filteredTransactions = transactions.filter((tx) => tx.date === target);
  } else if (reportType === 'weekly') {
    const start = new Date(baseDate);
    start.setDate(baseDate.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const end = new Date(baseDate);
    end.setHours(23, 59, 59, 999);
    filteredTransactions = transactions.filter((tx) => {
      const txDate = new Date(`${tx.date}T00:00:00`);
      return txDate >= start && txDate <= end;
    });
  } else if (reportType === 'monthly') {
    const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
    const end = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0, 23, 59, 59, 999);
    filteredTransactions = transactions.filter((tx) => {
      const txDate = new Date(`${tx.date}T00:00:00`);
      return txDate >= start && txDate <= end;
    });
  }
  
  // Calculate summary
  let totalGiven = 0;
  let totalReceived = 0;
  filteredTransactions.forEach((tx) => {
    if (tx.type === 'Give') totalGiven += Number(tx.amount || 0);
    else totalReceived += Number(tx.amount || 0);
  });
  
  let yPos = selectedDate ? 60 : 50;
  doc.setFontSize(11);
  doc.text(`Total Transactions: ${filteredTransactions.length}`, 20, yPos);
  yPos += 8;
  doc.text(`Total Given: ₹${totalGiven}`, 20, yPos);
  yPos += 8;
  doc.text(`Total Received: ₹${totalReceived}`, 20, yPos);
  yPos += 8;
  doc.text(`Balance: ₹${totalGiven - totalReceived}`, 20, yPos);
  yPos += 15;
  
  // Create table
  const tableData = filteredTransactions.map((tx) => {
    const customer = customers.find((c) => c.id === tx.customerId);
    return [
      tx.date,
      customer?.name || 'Unknown',
      tx.type,
      `₹${tx.amount}`,
      tx.description || '-'
    ];
  });
  
  if (typeof doc.autoTable === 'function') {
    doc.autoTable({
      head: [['Date', 'Customer', 'Type', 'Amount', 'Description']],
      body: tableData,
      startY: yPos,
      margin: { top: 10, right: 10, bottom: 10, left: 10 },
      styles: { fontSize: 10, cellPadding: 3, overflow: 'linebreak' },
      columnStyles: {
        0: { cellWidth: 25 },
        1: { cellWidth: 40 },
        2: { cellWidth: 20 },
        3: { cellWidth: 25 },
        4: { cellWidth: 40 },
      },
    });
  } else {
    tableData.forEach((row) => {
      if (yPos > 280) {
        doc.addPage();
        yPos = 20;
      }
      const line = row.map((value) => String(value).slice(0, 32)).join(' | ');
      doc.text(line, 20, yPos);
      yPos += 7;
    });
  }
  
  // Save the PDF
  doc.save(`${reportName}.pdf`);
}
