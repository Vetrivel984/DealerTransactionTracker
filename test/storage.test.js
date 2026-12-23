import test from 'node:test';
import assert from 'node:assert/strict';
import { loadFromSupabase, saveToSupabase } from '../js/storage.js';

test('loads customer and transaction data from Supabase through the API', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(url, '/api/data');
    return {
      ok: true,
      json: async () => ({ customers: [{ id: 1 }], transactions: [{ id: 2 }] }),
    };
  };

  try {
    assert.deepEqual(await loadFromSupabase(), {
      customers: [{ id: 1 }],
      transactions: [{ id: 2 }],
      source: 'supabase',
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('saves customer and transaction data through the API', async () => {
  const originalFetch = globalThis.fetch;
  const payload = { customers: [{ id: 1 }], transactions: [{ id: 2 }] };
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return { ok: true, text: async () => '{"saved":true}' };
  };

  try {
    assert.deepEqual(await saveToSupabase(payload.customers, payload.transactions), { saved: true });
    assert.equal(request.url, '/api/data');
    assert.equal(request.options.method, 'POST');
    assert.deepEqual(JSON.parse(request.options.body), payload);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
