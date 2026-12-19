import http from 'http';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { fileURLToPath } from 'url';

const port = process.env.PORT || 3000;
const rootDir = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(rootDir, 'data');
const dataFile = path.join(dataDir, 'dealer-data.json');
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

function runGitCommand(args, callback) {
  execFile('git', args, { cwd: rootDir }, (error, stdout, stderr) => {
    callback(error, stdout, stderr);
  });
}

function readJsonData(callback) {
  fs.readFile(dataFile, 'utf8', (error, content) => {
    if (error) {
      if (error.code === 'ENOENT') {
        callback(null, { customers: [], transactions: [] });
        return;
      }
      callback(error);
      return;
    }
    try {
      const data = JSON.parse(content);
      callback(null, {
        customers: Array.isArray(data.customers) ? data.customers : [],
        transactions: Array.isArray(data.transactions) ? data.transactions : [],
      });
    } catch (parseError) {
      callback(parseError);
    }
  });
}

function writeJsonData(data, callback) {
  fs.mkdir(dataDir, { recursive: true }, (mkdirError) => {
    if (mkdirError) {
      callback(mkdirError);
      return;
    }
    const tempFile = `${dataFile}.tmp`;
    fs.writeFile(tempFile, JSON.stringify(data, null, 2) + '\n', 'utf8', (writeError) => {
      if (writeError) {
        callback(writeError);
        return;
      }
      fs.rename(tempFile, dataFile, callback);
    });
  });
}

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/api/data') {
    readJsonData((error, data) => {
      if (error) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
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
        writeJsonData({ customers: payload.customers, transactions: payload.transactions }, (error) => {
          if (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: error.message }));
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ saved: true }));
        });
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message }));
      }
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/git/commit') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const payload = body ? JSON.parse(body) : {};
      const message = payload.message || `Updated dealer tracker data - ${new Date().toISOString()}`;

      runGitCommand(['add', '.'], (addError) => {
        if (addError) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(addError.message);
          return;
        }

        runGitCommand(['commit', '-m', message], (commitError, stdout, stderr) => {
          if (commitError && !stderr.includes('nothing to commit')) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end(stderr || commitError.message);
            return;
          }

          const output = stdout.trim() || stderr.trim() || 'No changes to commit';
          res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end(output);
        });
      });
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
