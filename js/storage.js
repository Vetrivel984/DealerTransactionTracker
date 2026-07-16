const STORAGE_KEYS = {
  customers: 'dealer-customers',
  transactions: 'dealer-transactions',
};

export function loadFromStorage() {
  const customers = JSON.parse(localStorage.getItem(STORAGE_KEYS.customers) || '[]');
  const transactions = JSON.parse(localStorage.getItem(STORAGE_KEYS.transactions) || '[]');
  return { customers, transactions };
}

export function saveToStorage(customers, transactions) {
  localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
  localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(transactions));
}

export function saveGitCommit() {
  return fetch('/api/git/commit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: `Updated dealer tracker data - ${new Date().toISOString()}` }),
  }).then(async (response) => {
    const text = await response.text();
    if (!response.ok) {
      throw new Error(text || 'Git commit failed');
    }
    return text;
  });
}
