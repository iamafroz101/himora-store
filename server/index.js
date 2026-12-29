import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DB_PATH,
  SESSION_DAYS,
  apiError,
  createOrder,
  createProduct,
  createSession,
  db,
  deleteProduct,
  deleteSession,
  getAccountState,
  getUserBySession,
  hashPassword,
  initDb,
  listAllOrders,
  listOrders,
  listProducts,
  updateOrderStatus,
  updateProduct,
  mergeAccountState,
  replaceCart,
  replaceWishlist,
  subscribe,
  verifyPassword
} from './db.js';
import { isEmailConfigured, notifyAdminOrder, sendCustomerReceipt } from './email.js';
import {
  assertEsewaConfigured,
  buildEsewaPaymentForOrder,
  esewaConfig,
  handleEsewaFailure,
  handleEsewaSuccess,
  siteBaseUrl,
  verifyOrderWithEsewa
} from './esewa.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');

function loadLocalEnv() {
  const envFile = path.join(root, '.env');
  if (!fs.existsSync(envFile)) return;

  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

loadLocalEnv();

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_USERNAME = process.env.HIMORA_ADMIN_USERNAME || '';
const ADMIN_PASSWORD = process.env.HIMORA_ADMIN_PASSWORD || '';
const MIN_ADMIN_PASSWORD_LENGTH = 8;
const ADMIN_SESSION_MS = 8 * 60 * 60 * 1000;
const adminSessions = new Map();
const adminLoginAttempts = new Map();
const MAX_ADMIN_ATTEMPTS = 5;
const ADMIN_LOCKOUT_MS = 15 * 60 * 1000;

initDb();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers
  });
  res.end(body);
}

function sendRedirect(res, location) {
  res.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  res.end();
}

function getCookies(req) {
  const cookies = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > -1) cookies[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return cookies;
}

function sessionCookie(token, req) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `himora_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}

function clearCookie(req) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `himora_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function adminCookie(token, req) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `himora_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${ADMIN_SESSION_MS / 1000}${secure}`;
}

function clearAdminCookie(req) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `himora_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function isAdminRequest(req) {
  const cookies = getCookies(req);
  const provided = cookies.himora_admin || '';
  const expiresAt = adminSessions.get(provided);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    adminSessions.delete(provided);
    return false;
  }
  return true;
}

function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function pruneAdminLoginAttempts(now = Date.now()) {
  for (const [key, attempt] of adminLoginAttempts) {
    if (attempt.resetAt <= now) adminLoginAttempts.delete(key);
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 8 * 1024 * 1024) {
        reject(apiError(413, 'Request body too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(apiError(400, 'Invalid JSON body.'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(distDir)) {
    sendJson(res, 404, { error: 'Frontend build not found. Run `npm run build` or use `npm run dev`.' });
    return;
  }
  const requested = pathname === '/' ? '/index.html' : pathname;
  let filePath = path.resolve(distDir, `.${requested}`);
  if (!filePath.startsWith(distDir + path.sep) && filePath !== distDir) {
    sendJson(res, 403, { error: 'Forbidden.' });
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    // SPA fallback for client-side routes.
    filePath = path.join(distDir, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable'
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const { pathname } = url;
  const origin = req.headers.origin;
  const corsHeaders = origin && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
    ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', 'Vary': 'Origin' }
    : {};

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      ...corsHeaders,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  try {
    if (!pathname.startsWith('/api/')) {
      if (req.method !== 'GET' && req.method !== 'HEAD') throw apiError(405, 'Method not allowed.');
      return serveStatic(req, res, pathname);
    }

    const cookies = getCookies(req);
    const token = cookies.himora_session;
    const user = getUserBySession(token);
    const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};

    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        database: path.basename(DB_PATH),
        products: db.prepare('SELECT COUNT(*) AS n FROM products').get().n,
        users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
        orders: db.prepare('SELECT COUNT(*) AS n FROM orders').get().n,
        emailNotifications: isEmailConfigured(),
        esewaMode: esewaConfig().env
      }, corsHeaders);
    }

    const esewaCallbackMatch = pathname.match(/^\/api\/payments\/esewa\/(success|failure)\/([^/]+)$/);
    if (esewaCallbackMatch && req.method === 'GET') {
      const kind = esewaCallbackMatch[1];
      const orderId = decodeURIComponent(esewaCallbackMatch[2]);
      const result = kind === 'success'
        ? await handleEsewaSuccess({ orderId, dataParam: url.searchParams.get('data') || '' })
        : await handleEsewaFailure({ orderId });

      let target = `${siteBaseUrl()}/?esewa=${encodeURIComponent(result.outcome)}&order=${encodeURIComponent(result.orderId || orderId)}`;
      if (result.outcome === 'success' && result.total != null) {
        target += `&total=${encodeURIComponent(result.total)}`;
      }
      return sendRedirect(res, target);
    }

    if (pathname === '/api/admin/login' && req.method === 'POST') {
      if (!ADMIN_USERNAME || ADMIN_PASSWORD.length < MIN_ADMIN_PASSWORD_LENGTH) {
        throw apiError(503, `Admin login is not configured. Set HIMORA_ADMIN_USERNAME and a password of at least ${MIN_ADMIN_PASSWORD_LENGTH} characters on the server.`);
      }

      const now = Date.now();
      pruneAdminLoginAttempts(now);
      const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const key = forwarded || req.socket.remoteAddress || 'unknown';
      const attempt = adminLoginAttempts.get(key);
      if (attempt && attempt.count >= MAX_ADMIN_ATTEMPTS) {
        throw apiError(429, 'Too many sign-in attempts. Try again in 15 minutes.');
      }

      const username = String(body.username || '');
      const password = String(body.password || '');
      const credentialsInRange = username.length <= 128 && password.length <= 1024;
      const usernameMatches = safeEqual(credentialsInRange ? username : '', ADMIN_USERNAME);
      const passwordMatches = safeEqual(credentialsInRange ? password : '', ADMIN_PASSWORD);
      if (!credentialsInRange || !usernameMatches || !passwordMatches) {
        const nextCount = (attempt?.count || 0) + 1;
        adminLoginAttempts.set(key, { count: nextCount, resetAt: now + ADMIN_LOCKOUT_MS });
        throw apiError(401, 'Incorrect admin username or password.');
      }

      adminLoginAttempts.delete(key);
      for (const [token, expiresAt] of adminSessions) {
        if (expiresAt <= now) adminSessions.delete(token);
      }
      const sessionToken = crypto.randomBytes(32).toString('hex');
      adminSessions.set(sessionToken, now + ADMIN_SESSION_MS);
      return sendJson(res, 200, { ok: true }, { ...corsHeaders, 'Set-Cookie': adminCookie(sessionToken, req) });
    }

    if (pathname === '/api/admin/logout' && req.method === 'POST') {
      const sessionToken = getCookies(req).himora_admin;
      if (sessionToken) adminSessions.delete(sessionToken);
      return sendJson(res, 200, { ok: true }, { ...corsHeaders, 'Set-Cookie': clearAdminCookie(req) });
    }

    if (pathname === '/api/admin/session' && req.method === 'GET') {
      return sendJson(res, 200, {
        authenticated: isAdminRequest(req),
        configured: Boolean(ADMIN_USERNAME && ADMIN_PASSWORD.length >= MIN_ADMIN_PASSWORD_LENGTH)
      }, corsHeaders);
    }

    if (pathname === '/api/products' && req.method === 'GET') {
      return sendJson(res, 200, { products: listProducts() }, corsHeaders);
    }

    if (pathname === '/api/products' && req.method === 'POST') {
      if (!isAdminRequest(req)) throw apiError(401, 'Admin sign-in required.');
      return sendJson(res, 201, { product: createProduct(body) }, corsHeaders);
    }

    const productMatch = pathname.match(/^\/api\/products\/(\d+)$/);
    if (productMatch) {
      const productId = Number(productMatch[1]);
      if (req.method === 'PUT') {
        if (!isAdminRequest(req)) throw apiError(401, 'Admin sign-in required.');
        return sendJson(res, 200, { product: updateProduct(productId, body) }, corsHeaders);
      }
      if (req.method === 'DELETE') {
        if (!isAdminRequest(req)) throw apiError(401, 'Admin sign-in required.');
        return sendJson(res, 200, deleteProduct(productId), corsHeaders);
      }
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      return sendJson(res, 200, {
        user,
        ...(user ? getAccountState(user.id) : {})
      }, corsHeaders);
    }

    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!name || !email || !password) throw apiError(400, 'Name, email and password are required.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw apiError(400, 'Please enter a valid email address.');
      if (password.length < 6) throw apiError(400, 'Password must be at least 6 characters.');
      if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
        throw apiError(409, 'An account with this email already exists.');
      }
      const result = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)')
        .run(name, email, hashPassword(password));
      const session = createSession(Number(result.lastInsertRowid));
      const state = mergeAccountState(Number(result.lastInsertRowid), body.guestState || {});
      return sendJson(res, 201, {
        user: { id: Number(result.lastInsertRowid), name, email },
        ...state
      }, { ...corsHeaders, 'Set-Cookie': sessionCookie(session.token, req) });
    }

    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const row = db.prepare('SELECT id, name, email, password_hash FROM users WHERE email = ?').get(email);
      if (!row || !verifyPassword(password, row.password_hash)) {
        throw apiError(401, 'Invalid email or password.');
      }
      if (token) deleteSession(token);
      const session = createSession(row.id);
      const state = mergeAccountState(row.id, body.guestState || {});
      return sendJson(res, 200, {
        user: { id: row.id, name: row.name, email: row.email },
        ...state
      }, { ...corsHeaders, 'Set-Cookie': sessionCookie(session.token, req) });
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      deleteSession(token);
      return sendJson(res, 200, { ok: true }, { ...corsHeaders, 'Set-Cookie': clearCookie(req) });
    }

    if (pathname === '/api/cart' && req.method === 'PUT') {
      if (!user) throw apiError(401, 'Sign in to save your bag.');
      const cart = replaceCart(user.id, body.items);
      return sendJson(res, 200, { cart }, corsHeaders);
    }

    if (pathname === '/api/wishlist' && req.method === 'PUT') {
      if (!user) throw apiError(401, 'Sign in to save your wishlist.');
      const wishlist = replaceWishlist(user.id, body.items);
      return sendJson(res, 200, { wishlist }, corsHeaders);
    }

    if (pathname === '/api/admin/orders' && req.method === 'GET') {
      if (!isAdminRequest(req)) throw apiError(401, 'Admin sign-in required.');
      return sendJson(res, 200, { orders: listAllOrders() }, corsHeaders);
    }

    const adminOrderMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)$/);
    if (adminOrderMatch && req.method === 'PUT') {
      if (!isAdminRequest(req)) throw apiError(401, 'Admin sign-in required.');
      const order = updateOrderStatus(decodeURIComponent(adminOrderMatch[1]), body.status);
      return sendJson(res, 200, { order }, corsHeaders);
    }

    if (pathname === '/api/orders' && req.method === 'GET') {
      if (!user) throw apiError(401, 'Sign in to view your orders.');
      return sendJson(res, 200, { orders: listOrders(user.id) }, corsHeaders);
    }

    const adminVerifyEsewaMatch = pathname.match(/^\/api\/admin\/orders\/([^/]+)\/verify-esewa$/);
    if (adminVerifyEsewaMatch && (req.method === 'POST' || req.method === 'PUT')) {
      if (!isAdminRequest(req)) throw apiError(401, 'Admin sign-in required.');
      const result = await verifyOrderWithEsewa(decodeURIComponent(adminVerifyEsewaMatch[1]));
      return sendJson(res, 200, result, corsHeaders);
    }

    if (pathname === '/api/orders' && req.method === 'POST') {
      const isEsewa = body.customer?.payment === 'eSewa';
      if (isEsewa) assertEsewaConfigured();
      const order = createOrder({ user, customer: body.customer, items: body.items });

      if (isEsewa) {
        return sendJson(res, 201, { order, esewa: buildEsewaPaymentForOrder(order.id) }, corsHeaders);
      }

      await Promise.allSettled([notifyAdminOrder(order), sendCustomerReceipt(order)]);
      return sendJson(res, 201, { order }, corsHeaders);
    }

    if (pathname === '/api/newsletter' && req.method === 'POST') {
      const status = subscribe(body.email);
      return sendJson(res, status === 'subscribed' ? 201 : 200, { status }, corsHeaders);
    }

    throw apiError(404, 'API endpoint not found.');
  } catch (err) {
    if (err.status) {
      sendJson(res, err.status, { error: err.message }, corsHeaders);
    } else {
      console.error(err);
      sendJson(res, 500, { error: 'Internal server error.' }, corsHeaders);
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log(`HIMORA database server listening on http://localhost:${PORT} (SQLite: ${DB_PATH})`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
