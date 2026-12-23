export async function loadFromSupabase() {
  try {
    const response = await fetch('/api/data');
    if (!response.ok) throw new Error('Could not load Supabase data');
    const data = await response.json();
    if (Array.isArray(data.customers) && Array.isArray(data.transactions)) {
      return { customers: data.customers, transactions: data.transactions, source: 'supabase' };
    }
  } catch (error) {
    console.warn('Could not load Supabase data:', error);
  }
  throw new Error('Could not connect to Supabase');
}

export async function saveToSupabase(customers, transactions) {
  const response = await fetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ customers, transactions }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(text || 'Could not save Supabase data');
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
