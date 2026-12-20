// Private admin area behind morgado.tech/admin (admin.html). Only Mateus can sign in.
//   GET  /api/admin?op=config        { clientId }  public Google client id for the sign-in button
//   POST /api/admin?op=login         { credential } Google ID token -> HttpOnly session cookie
//   POST /api/admin?op=logout
//   GET  /api/admin?op=me            { email } or 401
//   op=files|file|history|version|data   proxied to the Cloud Run avatar proxy (/admin/*), see avatar-proxy/admin.js
//
// Env (Vercel): GOOGLE_CLIENT_ID, ADMIN_EMAIL (comma-separated allow list), ADMIN_SESSION_SECRET (32+ random chars),
//               KNOWLEDGE_URL + KNOWLEDGE_SECRET (already set for the chat),
//               APPLICATIONS_URL (optional: link to the applications sheet, shown only after sign-in).
// The browser never sees a secret: it only holds the signed session cookie, which JavaScript cannot read.
const crypto = require('crypto');

const COOKIE = '__Host-adm';
const SESSION_SECONDS = 8 * 3600;
const PROXIED = new Set(['files', 'file', 'history', 'version', 'data']);

const b64u = buf => Buffer.from(buf).toString('base64url');
const allowList = () => (process.env.ADMIN_EMAIL || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const sessionSecret = () => {
  const s = process.env.ADMIN_SESSION_SECRET || '';
  return s.length >= 32 ? s : '';
};

function sign(payload, secret) {
  const body = b64u(JSON.stringify(payload));
  return `${body}.${b64u(crypto.createHmac('sha256', secret).update(body).digest())}`;
}

function verifySession(value, secret, now = Date.now()) {
  if (!value || !secret) return null;
  const [body, mac] = String(value).split('.');
  if (!body || !mac) return null;
  const want = b64u(crypto.createHmac('sha256', secret).update(body).digest());
  if (want.length !== mac.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(mac))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!p.email || !(p.exp * 1000 > now) || !allowList().includes(p.email)) return null;
    return p;
  } catch (_) { return null; }
}

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

// ---------- Google ID token (RS256 JWT) verified locally against Google's public keys ----------
let certs = { keys: [], at: 0 };
async function googleKeys(refresh = false) {
  // refresh: Google rotated its keys (unknown kid); refetch at most once a minute.
  if (certs.keys.length && Date.now() - certs.at < (refresh ? 60_000 : 3600_000)) return certs.keys;
  const r = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(5000) });
  if (!r.ok) throw new Error('certs_unavailable');
  certs = { keys: (await r.json()).keys || [], at: Date.now() };
  return certs.keys;
}

async function verifyGoogleToken(jwt, clientId, keys) {
  const parts = String(jwt || '').split('.');
  if (parts.length !== 3) return null;
  let header, claims;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch (_) { return null; }
  if (header.alg !== 'RS256') return null;
  let jwk = (keys || await googleKeys()).find(k => k.kid === header.kid);
  if (!jwk && !keys) jwk = (await googleKeys(true)).find(k => k.kid === header.kid);
  if (!jwk) return null;
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`),
    crypto.createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(parts[2], 'base64url'));
  if (!ok) return null;
  const now = Date.now() / 1000;
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) return null;
  if (claims.aud !== clientId || !(claims.exp > now) || claims.email_verified !== true) return null;
  return claims;
}

const tries = new Map();
function limited(ip) {
  const now = Date.now();
  const arr = (tries.get(ip) || []).filter(t => now - t < 600_000);
  arr.push(now); tries.set(ip, arr);
  if (tries.size > 500) tries.clear();
  return arr.length > 10;
}

function sameOrigin(req) {
  try {
    const o = new URL(String(req.headers.origin || ''));
    return o.protocol === 'https:' && !!req.headers.host && o.host === req.headers.host;
  } catch (_) { return false; }
}

function setCookie(res, value, maxAge) {
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`);
}

async function proxy(req, res, op, body) {
  const base = (process.env.KNOWLEDGE_URL || '').replace(/\/knowledge\/?$/, '');
  const secret = process.env.KNOWLEDGE_SECRET;
  if (!base || !secret) return res.status(503).json({ error: 'storage_not_configured' });
  const q = new URLSearchParams();
  for (const k of ['name', 'id', 'key', 'generation']) {
    const v = req.query && req.query[k];
    if (typeof v === 'string') q.set(k, v);
  }
  const method = ['GET', 'PUT', 'DELETE'].includes(req.method) ? req.method : 'GET';
  try {
    const r = await fetch(`${base}/admin/${op}?${q}`, {
      method,
      headers: { 'x-knowledge-secret': secret, 'content-type': 'application/json' },
      body: method === 'PUT' ? JSON.stringify(body || {}) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    let data;
    try { data = await r.json(); } catch (_) { data = { error: 'bad_upstream' }; }
    if (r.status === 404 && !data.error) data = { error: 'not_found' };
    return res.status(r.status).json(data);
  } catch (_) {
    return res.status(502).json({ error: 'storage_unreachable' });
  }
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const op = String((req.query && req.query.op) || '');
  const body = typeof req.body === 'string' ? (() => { try { return JSON.parse(req.body || '{}'); } catch (_) { return {}; } })() : (req.body || {});

  // Writes must come from our own page: custom header (forces a CORS preflight cross-site) + same-origin check.
  // Browsers always send Origin on POST/PUT/DELETE, so a missing, "null" or foreign Origin is refused.
  if (req.method !== 'GET') {
    if (req.headers['x-admin'] !== '1' || !sameOrigin(req)) return res.status(403).json({ error: 'forbidden' });
  }

  if (op === 'config' && req.method === 'GET') {
    const clientId = process.env.GOOGLE_CLIENT_ID || '';
    const ready = !!(clientId && allowList().length && sessionSecret());
    return res.status(200).json({ clientId: ready ? clientId : '', ready });
  }

  if (op === 'login' && req.method === 'POST') {
    const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
    if (limited(ip)) return res.status(429).json({ error: 'rate_limited' });
    const clientId = process.env.GOOGLE_CLIENT_ID, secret = sessionSecret();
    if (!clientId || !secret || !allowList().length) return res.status(503).json({ error: 'not_configured' });
    let claims = null;
    try { claims = await verifyGoogleToken(body.credential, clientId); } catch (_) { return res.status(502).json({ error: 'google_unreachable' }); }
    const email = claims && String(claims.email).toLowerCase();
    if (!email || !allowList().includes(email)) return res.status(403).json({ error: 'not_allowed' });
    setCookie(res, sign({ email, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS }, secret), SESSION_SECONDS);
    return res.status(200).json({ email, name: claims.given_name || claims.name || '', applicationsUrl: process.env.APPLICATIONS_URL || '' });
  }

  if (op === 'logout' && req.method === 'POST') {
    setCookie(res, '', 0);
    return res.status(200).json({ ok: true });
  }

  const session = verifySession(readCookie(req, COOKIE), sessionSecret());
  if (!session) return res.status(401).json({ error: 'signed_out' });

  if (op === 'me' && req.method === 'GET') return res.status(200).json({ email: session.email, applicationsUrl: process.env.APPLICATIONS_URL || '' });
  if (PROXIED.has(op)) return proxy(req, res, op, body);
  return res.status(404).json({ error: 'not_found' });
};

module.exports._test = { sign, verifySession, verifyGoogleToken };
