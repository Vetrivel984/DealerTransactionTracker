import test from 'node:test';
import assert from 'node:assert/strict';
import { supabaseConfig } from '../js/supabase-config.js';
import { getSession, signIn } from '../js/supabase.js';
import { loadFromSupabase, saveToSupabase } from '../js/storage.js';

const sessionKey = 'dealer-tracker-supabase-session';

function makeResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => body === null ? '' : JSON.stringify(body),
  };
}

function setup(fetchStub, initialSession) {
  const originalFetch = globalThis.fetch;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const originalConfig = { ...supabaseConfig };
  const values = new Map();
  if (initialSession) values.set(sessionKey, JSON.stringify(initialSession));

  Object.assign(supabaseConfig, {
    url: 'https://test-project.supabase.co',
    anonKey: 'test-publishable-key',
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  });
  globalThis.fetch = fetchStub;

  return () => {
    globalThis.fetch = originalFetch;
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else delete globalThis.localStorage;
    Object.assign(supabaseConfig, originalConfig);
  };
}

function validSession(overrides = {}) {
  return {
    access_token: 'current-access-token',
    refresh_token: 'current-refresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: 'f2c46f90-e26a-4653-81ca-14125ed191a9', email: 'dealer@example.com' },
    ...overrides,
  };
}

test('loads customer and transaction data with the signed-in user token', async () => {
  const requests = [];
  const cleanup = setup(async (url, options) => {
    requests.push({ url, options });
    if (url.includes('/customers?')) {
      return makeResponse([{ id: '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f', name: 'Customer', created_date: '2025-01-01' }]);
    }
    return makeResponse([{
      id: '3de30d7a-f710-4362-8e91-547f6d1dd1d2',
      customer_id: '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f',
      type: 'Give',
      amount: '12.50',
    }]);
  }, validSession());

  try {
    assert.deepEqual(await loadFromSupabase(), {
      customers: [{
        id: '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f',
        name: 'Customer',
        mobile: '',
        address: '',
        notes: '',
        createdDate: '2025-01-01',
      }],
      transactions: [{
        id: '3de30d7a-f710-4362-8e91-547f6d1dd1d2',
        customerId: '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f',
        date: undefined,
        type: 'Give',
        amount: 12.5,
        description: '',
        createdAt: undefined,
        updatedAt: undefined,
      }],
      source: 'supabase',
    });
    assert.equal(requests.length, 2);
    for (const request of requests) {
      assert.equal(request.options.headers.apikey, 'test-publishable-key');
      assert.equal(request.options.headers.Authorization, 'Bearer current-access-token');
    }
  } finally {
    cleanup();
  }
});

test('shows Supabase row-level security errors instead of reporting a successful load', async () => {
  const cleanup = setup(async () => makeResponse({
    message: 'new row violates row-level security policy',
  }, 403), validSession());

  try {
    await assert.rejects(loadFromSupabase(), /Supabase request failed: new row violates row-level security policy/);
  } finally {
    cleanup();
  }
});

test('explains how to resolve a missing Supabase save function', async () => {
  const cleanup = setup(async () => makeResponse({
    code: 'PGRST202',
    message: 'Could not find the function public.save_tracker_data',
    hint: 'Apply the database migration.',
  }, 404), validSession());

  try {
    await assert.rejects(
      saveToSupabase([], []),
      /Supabase cannot find the save function\. Apply migrations 001, 002, and 003/,
    );
  } finally {
    cleanup();
  }
});

test('reports missing public configuration before making a Supabase request', async () => {
  let requestMade = false;
  const cleanup = setup(async () => {
    requestMade = true;
    throw new Error('Unexpected request');
  });
  supabaseConfig.url = 'https://YOUR_PROJECT_REF.supabase.co';
  supabaseConfig.anonKey = 'YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY';

  try {
    await assert.rejects(signIn('dealer@example.com', 'password123'), /Configure the Supabase project URL/);
    assert.equal(requestMade, false);
  } finally {
    cleanup();
  }
});

test('sign-in stores the Supabase session and sends the public API key', async () => {
  let request;
  const session = validSession({ expires_in: 3600, expires_at: undefined });
  const cleanup = setup(async (url, options) => {
    request = { url, options };
    return makeResponse(session);
  });

  try {
    const result = await signIn('dealer@example.com', 'password123');
    assert.equal(request.url, 'https://test-project.supabase.co/auth/v1/token?grant_type=password');
    assert.equal(request.options.headers.apikey, 'test-publishable-key');
    assert.deepEqual(JSON.parse(request.options.body), {
      email: 'dealer@example.com',
      password: 'password123',
    });
    assert.equal(result.access_token, 'current-access-token');
    assert.ok(globalThis.localStorage.getItem(sessionKey));
  } finally {
    cleanup();
  }
});

test('concurrent expired-session requests share one token refresh', async () => {
  let refreshCalls = 0;
  const cleanup = setup(async (url) => {
    if (url.includes('/auth/v1/token?grant_type=refresh_token')) {
      refreshCalls += 1;
      return makeResponse(validSession({
        access_token: 'refreshed-access-token',
        refresh_token: 'refreshed-refresh-token',
        expires_in: 3600,
        expires_at: undefined,
      }));
    }
    throw new Error(`Unexpected request: ${url}`);
  }, validSession({ expires_at: 0 }));

  try {
    const sessions = await Promise.all([getSession(), getSession()]);
    assert.equal(refreshCalls, 1);
    assert.equal(sessions[0].access_token, 'refreshed-access-token');
    assert.equal(sessions[1].access_token, 'refreshed-access-token');
  } finally {
    cleanup();
  }
});

test('saves all tracker data in one authenticated database transaction', async () => {
  let request;
  const customers = [{
    id: '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f',
    name: 'Customer',
    createdDate: '2025-01-01',
  }];
  const transactions = [{
    id: '3de30d7a-f710-4362-8e91-547f6d1dd1d2',
    customerId: '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f',
    date: '2025-01-02',
    type: 'Give',
    amount: 12.5,
  }];
  const cleanup = setup(async (url, options) => {
    request = { url, options };
    return makeResponse({ saved: true });
  }, validSession());

  try {
    assert.deepEqual(await saveToSupabase(customers, transactions), { saved: true });
    assert.equal(request.url, 'https://test-project.supabase.co/rest/v1/rpc/save_tracker_data');
    assert.equal(request.options.method, 'POST');
    assert.equal(request.options.headers.Authorization, 'Bearer current-access-token');
    assert.deepEqual(JSON.parse(request.options.body), {
      p_customers: [{
        id: '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f',
        name: 'Customer',
        mobile: '',
        address: '',
        notes: '',
        created_date: '2025-01-01',
      }],
      p_transactions: [{
        id: '3de30d7a-f710-4362-8e91-547f6d1dd1d2',
        customer_id: '5a8f3f16-0c67-4d32-8aa8-a9ee47d0389f',
        date: '2025-01-02',
        type: 'Give',
        amount: 12.5,
        description: '',
        created_at: null,
        updated_at: null,
      }],
    });
  } finally {
    cleanup();
  }
});

test('rejects a save when Supabase denies it under row-level security', async () => {
  const cleanup = setup(async () => makeResponse({
    message: 'new row violates row-level security policy',
  }, 403), validSession());

  try {
    await assert.rejects(
      saveToSupabase([], []),
      /Supabase request failed: new row violates row-level security policy/,
    );
  } finally {
    cleanup();
  }
});
