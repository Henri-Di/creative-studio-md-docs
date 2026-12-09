import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const output = fileURLToPath(
  new URL('../dist/portal/', import.meta.url)
);

const manifestPath = path.join(output, 'build-manifest.json');

if (!fs.existsSync(manifestPath)) {
  console.error('Portal unavailable. Run npm run build:portal first.');
  process.exit(1);
}

const manifest = JSON.parse(
  fs.readFileSync(manifestPath, 'utf8')
);

if (manifest.kind !== 'studio-md-documentation-portal') {
  throw new Error('Unexpected portal build manifest');
}

const allowed = new Set(manifest.files);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png'
};

const host = '127.0.0.1';
const port = 4173;

const server = http.createServer((request, response) => {
  try {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end();
      return;
    }

    const url = new URL(request.url, `http://${host}:${port}`);

    const relativePath = url.pathname === '/'
      ? 'index.html'
      : decodeURIComponent(url.pathname.slice(1));

    if (!allowed.has(relativePath)) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }

    const file = path.join(output, relativePath);
    const extension = path.extname(file);
    const body = fs.readFileSync(file);

    response.writeHead(200, {
      'Content-Type': mime[extension] ?? 'application/octet-stream',
      'Content-Length': body.length,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store'
    });

    response.end(
      request.method === 'HEAD' ? undefined : body
    );
  } catch {
    response.writeHead(404);
    response.end('Not found');
  }
});

server.on('error', (error) => {
  console.error(`[FAIL] Preview server: ${error.message}`);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log('Studio M&D - Documentation Portal');
  console.log(`Preview: http://${host}:${port}`);
  console.log('Local preview only. Press Ctrl+C to stop.');
});
