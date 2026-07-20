export function filterTransactionsByPeriod(transactions, type, referenceDate = new Date(), selectedDate = '') {
  const baseDate = new Date(referenceDate);
  if (Number.isNaN(baseDate.getTime())) {
    return [...transactions];
  }

  if (type === 'daily') {
    const target = selectedDate || baseDate.toISOString().slice(0, 10);
    return transactions.filter((tx) => tx.date === target);
  }

  if (type === 'weekly') {
    const start = new Date(baseDate);
    start.setDate(baseDate.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    const end = new Date(baseDate);
    end.setHours(23, 59, 59, 999);
    return transactions.filter((tx) => {
      const txDate = new Date(`${tx.date}T00:00:00`);
      return txDate >= start && txDate <= end;
    });
  }

  if (type === 'monthly') {
    const start = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
    const end = new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 0, 23, 59, 59, 999);
    return transactions.filter((tx) => {
      const txDate = new Date(`${tx.date}T00:00:00`);
      return txDate >= start && txDate <= end;
    });
  }

  return [...transactions];
}

export function buildReport(transactions, customers, type, selectedDate = '') {
  const filteredTransactions = filterTransactionsByPeriod(transactions, type, new Date(), selectedDate);
  const summary = { totalGiven: 0, totalReceived: 0, count: filteredTransactions.length };
  filteredTransactions.forEach((tx) => {
    if (tx.type === 'Give') summary.totalGiven += Number(tx.amount || 0);
    else summary.totalReceived += Number(tx.amount || 0);
  });

  const lines = [
    `Report: ${type}`,
    `Generated: ${new Date().toLocaleString()}`,
    `Transactions: ${filteredTransactions.length}`,
    `Total Give: ${summary.totalGiven}`,
    `Total Got: ${summary.totalReceived}`,
    `Balance: ${summary.totalGiven - summary.totalReceived}`,
    '',
    'Transactions:',
  ];

  filteredTransactions.forEach((tx) => {
    const customer = customers.find((item) => item.id === tx.customerId);
    lines.push(`${tx.date} | ${customer?.name || 'Unknown'} | ${tx.type} | ${tx.amount} | ${tx.description}`);
  });

  return lines.join('\n');
}
