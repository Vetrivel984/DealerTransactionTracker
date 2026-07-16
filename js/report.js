export function buildReport(transactions, customers, type) {
  const summary = { totalGiven: 0, totalReceived: 0, count: transactions.length };
  transactions.forEach((tx) => {
    if (tx.type === 'Give') summary.totalGiven += tx.amount;
    else summary.totalReceived += tx.amount;
  });

  const lines = [
    `Report: ${type}`,
    `Generated: ${new Date().toLocaleString()}`,
    `Transactions: ${transactions.length}`,
    `Total Give: ${summary.totalGiven}`,
    `Total Got: ${summary.totalReceived}`,
    `Balance: ${summary.totalGiven - summary.totalReceived}`,
    '',
    'Transactions:',
  ];

  transactions.forEach((tx) => {
    const customer = customers.find((item) => item.id === tx.customerId);
    lines.push(`${tx.date} | ${customer?.name || 'Unknown'} | ${tx.type} | ${tx.amount} | ${tx.description}`);
  });

  return lines.join('\n');
}
