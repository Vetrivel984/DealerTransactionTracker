const STORAGE_KEYS = {
  customers: 'dealer-customers',
  transactions: 'dealer-transactions',
};

export function loadFromStorage() {
  let customers = [];
  let transactions = [];
  try {
    customers = JSON.parse(localStorage.getItem(STORAGE_KEYS.customers) || '[]');
    transactions = JSON.parse(localStorage.getItem(STORAGE_KEYS.transactions) || '[]');
  } catch (error) {
    console.warn('Could not read browser storage:', error);
  }
  return { customers, transactions };
}

export function saveToStorage(customers, transactions) {
  localStorage.setItem(STORAGE_KEYS.customers, JSON.stringify(customers));
  localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(transactions));
}

export async function loadFromJson() {
  try {
    const response = await fetch('/api/data');
    if (!response.ok) throw new Error('Could not load JSON data');
    const data = await response.json();
    if (Array.isArray(data.customers) && Array.isArray(data.transactions)) {
      return { customers: data.customers, transactions: data.transactions, source: 'json' };
    }
  } catch (error) {
    console.warn('Could not load server JSON:', error);
  }
  return { ...loadFromStorage(), source: 'local' };
}

export async function saveToJson(customers, transactions) {
  const response = await fetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customers, transactions }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(text || 'Could not save JSON data');
  return text ? JSON.parse(text) : { saved: true };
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
