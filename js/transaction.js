import { createId } from './ids.js';

export function addTransaction(transactions, tx) {
  return [
    ...transactions,
    {
      id: createId(),
      customerId: tx.customerId,
      date: tx.date,
      type: tx.type,
      amount: Number(tx.amount),
      description: tx.description,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];
}

export function updateTransaction(transactions, tx) {
  return transactions.map((item) => (item.id === tx.id ? { ...item, ...tx, amount: Number(tx.amount), updatedAt: new Date().toISOString() } : item));
}

export function deleteTransaction(transactions, transactionId) {
  return transactions.filter((tx) => tx.id !== transactionId);
}

export function getTransactionSummary(transactions) {
  const totalGiven = transactions.filter((tx) => tx.type === 'Give').reduce((sum, tx) => sum + tx.amount, 0);
  const totalReceived = transactions.filter((tx) => tx.type === 'Got').reduce((sum, tx) => sum + tx.amount, 0);
  return { totalGiven, totalReceived, netBalance: totalGiven - totalReceived };
}

export function filterTransactions(transactions, query, customerId) {
  return transactions.filter((tx) => {
    const matchesQuery = !query || [tx.description, tx.type].some((value) => (value || '').toLowerCase().includes(query.toLowerCase()));
    const matchesCustomer = !customerId || tx.customerId === Number(customerId);
    return matchesQuery && matchesCustomer;
  });
}
