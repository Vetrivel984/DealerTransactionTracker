export async function loadFromSupabase() {
  let response;
  try {
    response = await fetch('/api/data');
  } catch (error) {
    throw new Error(`Could not reach the application server: ${error.message}`, { cause: error });
  }

  let data;
  try {
    data = await response.json();
  } catch (error) {
    throw new Error(`Invalid response from the application server (HTTP ${response.status})`, { cause: error });
  }

  if (!response.ok) {
    const detail = typeof data?.error === 'string' ? data.error : `HTTP ${response.status}`;
    throw new Error(`Supabase request failed: ${detail}`);
  }

  if (!Array.isArray(data.customers) || !Array.isArray(data.transactions)) {
    throw new Error('Invalid data response from the application server');
  }
  return { customers: data.customers, transactions: data.transactions, source: 'supabase' };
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
