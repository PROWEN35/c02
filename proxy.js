#!/usr/bin/env node
// C02: a web proxy with its own engine (c02-engine, no Ultraviolet/Scramjet).
// Run `npm start`, then open http://localhost:8080.
//
// How it works:
//   - Sites load at /~/https/<host>/<path>. The server fetches them and rewrites HTML, CSS and
//     JavaScript so links, scripts and `location` keep pointing through the proxy.
//   - A small runtime injected into every page fakes location/cookies/storage and wraps
//     navigation, workers and WebSockets.
//   - A service worker catches the few requests that slip past rewriting.
//
// Env vars: PORT (default 8080), HOST (default 127.0.0.1), C02_ALLOW_PRIVATE=1 to allow LAN targets.
// Keep HOST on 127.0.0.1 unless you mean to share it: on 0.0.0.0 anyone on your network can
// browse through this machine.
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createEngine } = require('c02-engine');
const { Shield } = require('c02-engine/shield');

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(PUBLIC, '.' + rel);
  if (!file.startsWith(PUBLIC + path.sep)) return false;
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;
  const headers = {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'content-length': stat.size,
    // Versioned runtime files (?v=...) never change; everything else revalidates.
    'cache-control': req.url.includes('?v=') ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  headers['x-content-type-options'] = 'nosniff';
  if (headers['content-type'].startsWith('text/html')) {
    // The C02 shell itself: only its own scripts, and no other site may frame it.
    headers['content-security-policy'] =
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
      "font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-src 'self'; " +
      "frame-ancestors 'self'; base-uri 'none'; form-action 'self'; object-src 'none'";
  }
  res.writeHead(200, headers);
  if (req.method === 'HEAD') res.end();
  else fs.createReadStream(file).pipe(res);
  return true;
}

// ---- request guards
// C02 holds your proxied sites' cookies, so other websites must not be able to use it.
const LOOPBACK = HOST === '127.0.0.1' || HOST === 'localhost' || HOST === '::1';
const LOCAL_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);

const engine = createEngine({
  shield: new Shield({ cacheDir: path.join(__dirname, '.cache') }),
  extensionsFile: path.join(__dirname, '.cache', 'extensions.json'),
  hosts: LOOPBACK ? [...LOCAL_HOSTS] : undefined,
});

// DNS-rebinding protection: a site that points its own name at 127.0.0.1 gets refused.
function hostAllowed(req) {
  return !LOOPBACK || LOCAL_HOSTS.has(String(req.headers.host || '').toLowerCase());
}

// Requests started by another website (Sec-Fetch-Site cross-site/same-site) are refused,
// unless they come from a page inside C02 (e.g. a sandboxed frame, whose origin is opaque).
function fromC02(req) {
  const site = req.headers['sec-fetch-site'];
  if (!site || site === 'same-origin' || site === 'none') return true;
  try {
    const ref = new URL(req.headers.referer);
    return ref.host === req.headers.host && ref.pathname.startsWith('/~');
  } catch {
    return false;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://x');
    if (!hostAllowed(req)) {
      res.writeHead(421, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('Unknown host');
    }
    // Proxied sites, the page runtime, cookies, Shield settings and escaped requests.
    if (await engine.handle(req, res)) return;
    const isShellPage = pathname === '/' || pathname === '/index.html';
    if (!isShellPage && !fromC02(req)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('C02 only accepts requests from its own pages.');
    }
    if (pathname === '/ping') {
      res.writeHead(204, { 'cache-control': 'no-store' });
      return res.end();
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(req, res, pathname)) return;
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  } catch (err) {
    console.error(err);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Proxy error');
  }
});

server.keepAliveTimeout = 65000;
engine.attach(server);

server.listen(PORT, HOST, () => {
  console.log(`C02 running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
});
