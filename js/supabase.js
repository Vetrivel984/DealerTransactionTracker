import { supabaseConfig } from './supabase-config.js';

const sessionKey = 'dealer-tracker-supabase-session';
let sessionRefreshPromise;

function getConfig() {
  const { url, anonKey } = supabaseConfig;
  if (!url || url.includes('YOUR_PROJECT_REF') || !anonKey || anonKey.includes('YOUR_')) {
    throw new Error('Configure the Supabase project URL and publishable (anon) key in js/supabase-config.js.');
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error('The Supabase project URL in js/supabase-config.js is invalid.');
  }
  if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost' && parsedUrl.hostname !== '127.0.0.1') {
    throw new Error('The Supabase project URL must use HTTPS.');
  }
  return { url: parsedUrl.toString().replace(/\/$/, ''), anonKey };
}

export function validateSupabaseConfig() {
  getConfig();
}

function readSession() {
  const stored = localStorage.getItem(sessionKey);
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    localStorage.removeItem(sessionKey);
    return null;
  }
}

function saveSession(session) {
  if (!session?.access_token || !session?.refresh_token) return null;
  const normalized = {
    ...session,
    expires_at: session.expires_at || Math.floor(Date.now() / 1000) + (session.expires_in || 3600),
  };
  localStorage.setItem(sessionKey, JSON.stringify(normalized));
  return normalized;
}

function clearSession() {
  localStorage.removeItem(sessionKey);
}

async function readResponse(response) {
  const text = await response.text();
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { message: text };
    }
  }

  if (!response.ok) {
    const message = body?.msg || body?.message || body?.error_description || body?.error || `HTTP ${response.status}`;
    throw new Error(`Supabase request failed: ${message}`);
  }
  return body;
}

async function authRequest(path, body, accessToken) {
  const { url, anonKey } = getConfig();
  let response;
  try {
    response = await fetch(`${url}/auth/v1/${path}`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify(body),
    });
  } catch (error) {
    throw new Error(`Could not reach Supabase at ${url}: ${error.message}`, { cause: error });
  }
  return readResponse(response);
}

export async function signUp(email, password) {
  const result = await authRequest('signup', { email, password });
  if (result.access_token) result.session = saveSession(result);
  return result;
}

export async function signIn(email, password) {
  const result = await authRequest('token?grant_type=password', { email, password });
  return saveSession(result);
}

export async function getSession() {
  const session = readSession();
  if (!session) return null;
  if (!session.access_token || !session.refresh_token) {
    clearSession();
    return null;
  }
  if (session.expires_at * 1000 > Date.now() + 30_000) return session;

  if (!sessionRefreshPromise) {
    sessionRefreshPromise = authRequest('token?grant_type=refresh_token', {
      refresh_token: session.refresh_token,
    })
      .then(saveSession)
      .catch((error) => {
        if (!error.message.startsWith('Could not reach Supabase')) clearSession();
        throw new Error(`Your Supabase session expired. Please sign in again. ${error.message}`, { cause: error });
      })
      .finally(() => {
        sessionRefreshPromise = null;
      });
  }
  return sessionRefreshPromise;
}

export async function signOut() {
  const session = await getSession();
  try {
    if (session) await authRequest('logout', {}, session.access_token);
  } finally {
    clearSession();
  }
}

export async function supabaseRequest(path, options = {}) {
  const { url, anonKey } = getConfig();
  const session = await getSession();
  if (!session) throw new Error('Sign in to access your Supabase data.');

  let response;
  try {
    response = await fetch(`${url}/rest/v1/${path}`, {
      ...options,
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${session.access_token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch (error) {
    throw new Error(`Could not reach Supabase at ${url}: ${error.message}`, { cause: error });
  }
  return readResponse(response);
}
