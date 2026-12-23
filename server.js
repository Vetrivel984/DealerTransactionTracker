import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const envFile = path.join(rootDir, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

const port = process.env.PORT || 3000;
const supabaseUrl = process.env.SUPABASE_URL || 'https://annmkzwryslnbzeybcqs.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function supabaseHeaders(prefer) {
  const headers = {
    apikey: supabaseKey,
    Authorization: `Bearer ${supabaseKey}`,
  };
  if (prefer) headers.Prefer = prefer;
  return headers;
}

async function supabaseRequest(pathname, options = {}) {
  if (!supabaseKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY is required');
  let response;
  try {
    response = await fetch(`${supabaseUrl}/rest/v1/${pathname}`, {
      ...options,
      headers: { ...supabaseHeaders(options.prefer), ...options.headers },
    });
  } catch (error) {
    throw new Error(`Could not reach Supabase at ${supabaseUrl}: ${error.message}`, { cause: error });
  }
  const text = await response.text();
  if (!response.ok) throw new Error(text || `Supabase request failed (${response.status})`);
  return text ? JSON.parse(text) : null;
}

async function readSupabaseData() {
  const [customerRows, transactionRows] = await Promise.all([
    supabaseRequest('customers?select=*&order=id.asc'),
    supabaseRequest('transactions?select=*&order=id.asc'),
  ]);
  return {
    customers: customerRows.map((row) => ({
      id: row.id,
      name: row.name,
      mobile: row.mobile || '',
      address: row.address || '',
      notes: row.notes || '',
      createdDate: row.created_date,
    })),
    transactions: transactionRows.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      date: row.date,
      type: row.type,
      amount: Number(row.amount),
      description: row.description || '',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    })),
  };
}

async function writeSupabaseData(payload) {
  await supabaseRequest('transactions?id=not.is.null', {
    method: 'DELETE',
  });
  await supabaseRequest('customers?id=not.is.null', {
    method: 'DELETE',
  });

  if (payload.customers.length) {
    await supabaseRequest('customers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      prefer: 'resolution=merge-duplicates',
      body: JSON.stringify(payload.customers.map((customer) => ({
        id: customer.id,
        name: customer.name,
        mobile: customer.mobile || '',
        address: customer.address || '',
        notes: customer.notes || '',
        created_date: customer.createdDate || null,
      }))),
    });
  }
  if (payload.transactions.length) {
    await supabaseRequest('transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      prefer: 'resolution=merge-duplicates',
      body: JSON.stringify(payload.transactions.map((tx) => ({
        id: tx.id,
        customer_id: tx.customerId,
        date: tx.date,
        type: tx.type,
        amount: Number(tx.amount),
        description: tx.description || '',
        created_at: tx.createdAt || null,
        updated_at: tx.updatedAt || null,
      }))),
    });
  }
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/api/data') {
    readSupabaseData()
      .then((data) => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(data));
      })
      .catch((error) => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message }));
      });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/data') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body || '{}');
        if (!Array.isArray(payload.customers) || !Array.isArray(payload.transactions)) {
          throw new Error('customers and transactions must be arrays');
        }
        writeSupabaseData(payload)
          .then(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ saved: true }));
          })
          .catch((error) => {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: error.message }));
          });
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message }));
      }
    });
    return;
  }

  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
    return;
  }

  let filePath = req.url === '/' ? '/index.html' : req.url;
  filePath = path.normalize(filePath).replace(/^\/+/, '');
  const resolvedPath = path.join(rootDir, filePath);

  if (!resolvedPath.startsWith(rootDir)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }

  fs.readFile(resolvedPath, (error, content) => {
    if (error) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = contentTypes[ext] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(content);
  });
});

server.listen(port, () => {
  console.log(`Dealer tracker server running on http://localhost:${port}`);
});
