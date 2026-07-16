const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const port = process.env.PORT || 3000;
const rootDir = __dirname;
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

const server = http.createServer((req, res) => {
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
