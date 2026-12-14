#!/usr/bin/env node
// C02: a web proxy with its own engine (no Ultraviolet/Scramjet).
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
const { CookieJar } = require('./server/cookies');
const { handleProxy, handleEscaped, handleCookie } = require('./server/proxy');
const { attachWebSockets } = require('./server/websocket');
const { Shield } = require('./server/adblock');

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1';
const PUBLIC = path.join(__dirname, 'public');

const jar = new CookieJar();
const shield = new Shield();

// GET /c02/shield?page=<url>  -> state for that page
// POST /c02/shield?page=<url> -> body {"enabled": bool} or {"siteEnabled": bool}
async function handleShield(req, res) {
  const page = new URL(req.url, 'http://x').searchParams.get('page') || '';
  if (req.method === 'POST') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) break;
    }
    try {
      const change = JSON.parse(body);
      if (typeof change.enabled === 'boolean') shield.enabled = change.enabled;
      if (typeof change.siteEnabled === 'boolean') {
        const host = new URL(page).hostname;
        if (change.siteEnabled) shield.allowed.delete(host);
        else shield.allowed.add(host);
      }
      shield.saveSettings();
    } catch {
      res.writeHead(400);
      return res.end();
    }
  }
  res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(shield.state(page)));
}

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
  if (pathname === '/c02/sw.js') headers['service-worker-allowed'] = '/';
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
    const isShellPage = pathname === '/' || pathname === '/index.html';
    if (!isShellPage && !fromC02(req)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('C02 only accepts requests from its own pages.');
    }
    if (pathname.startsWith('/~')) return await handleProxy(req, res, jar, shield);
    if (pathname === '/c02/cookie') return await handleCookie(req, res, jar);
    if (pathname === '/c02/shield') return await handleShield(req, res);
    if (pathname === '/ping') {
      res.writeHead(204, { 'cache-control': 'no-store' });
      return res.end();
    }
    if (!pathname.startsWith('/c02/') && handleEscaped(req, res)) return;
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
attachWebSockets(server, jar, (req) => {
  // Only C02's own pages may open WebSockets through it.
  if (!hostAllowed(req)) return false;
  const origin = req.headers.origin;
  return origin === `http://${req.headers.host}` || (origin === 'null' && fromC02(req));
});

server.listen(PORT, HOST, () => {
  console.log(`C02 running at http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
});
