// Private admin area: api/admin.js (Google sign-in + session) and avatar-proxy/admin.js (bucket storage).
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const { mockRes } = require('./helpers');

process.env.GOOGLE_CLIENT_ID = 'client-123.apps.googleusercontent.com';
process.env.ADMIN_EMAIL = 'owner@example.com';
process.env.ADMIN_SESSION_SECRET = 'x'.repeat(40);
process.env.KNOWLEDGE_URL = 'https://proxy.example/knowledge';
process.env.KNOWLEDGE_SECRET = 'k-secret';

const admin = require('../api/admin');
const { createAdmin, isKnowledgeFile } = require('../avatar-proxy/admin');

// ---------- fake Google signing key ----------
const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function idToken(claims) {
  const head = b64({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const body = b64({ iss: 'https://accounts.google.com', aud: process.env.GOOGLE_CLIENT_ID, exp: Date.now() / 1000 + 600, email_verified: true, ...claims });
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), privateKey).toString('base64url');
  return `${head}.${body}.${sig}`;
}

const realFetch = global.fetch;
let upstream = [];
global.fetch = async (url, opts = {}) => {
  if (String(url).includes('oauth2/v3/certs')) return new Response(JSON.stringify({ keys: [jwk] }));
  upstream.push({ url: String(url), opts });
  return new Response(JSON.stringify({ files: [] }), { status: 200 });
};
test.after(() => { global.fetch = realFetch; });

const req = ({ method = 'GET', op, query = {}, body, headers = {} }) => ({
  method, body, query: { op, ...query },
  headers: { host: 'morgado.tech', 'x-forwarded-for': '203.0.113.' + Math.floor(Math.random() * 250), ...headers },
});
const call = async r => { const res = mockRes(); await admin(r, res); return res; };
const cookieOf = res => String(res.headers['set-cookie']).split(';')[0];

test('config exposes only the public client id', async () => {
  const res = await call(req({ op: 'config' }));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { clientId: process.env.GOOGLE_CLIENT_ID, ready: true });
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('everything else needs a session', async () => {
  for (const op of ['me', 'files', 'file', 'data']) assert.equal((await call(req({ op }))).statusCode, 401);
});

test('writes need the x-admin header and a same-origin request', async () => {
  assert.equal((await call(req({ method: 'POST', op: 'login', body: {} }))).statusCode, 403);
  const res = await call(req({ method: 'POST', op: 'login', body: {}, headers: { 'x-admin': '1', origin: 'https://evil.example' } }));
  assert.equal(res.statusCode, 403);
});

test('login accepts only a valid Google token for the allowed account', async () => {
  const h = { 'x-admin': '1', origin: 'https://morgado.tech' };
  const login = c => call(req({ method: 'POST', op: 'login', body: { credential: c }, headers: h }));
  assert.equal((await login(idToken({ email: 'someone@example.com' }))).statusCode, 403);
  assert.equal((await login(idToken({ email: 'owner@example.com', aud: 'other-client' }))).statusCode, 403);
  assert.equal((await login(idToken({ email: 'owner@example.com', exp: 1 }))).statusCode, 403);
  assert.equal((await login(idToken({ email: 'owner@example.com', email_verified: false }))).statusCode, 403);
  const forged = idToken({ email: 'someone@example.com' }).split('.');
  forged[1] = b64({ iss: 'accounts.google.com', aud: process.env.GOOGLE_CLIENT_ID, exp: Date.now() / 1000 + 600, email_verified: true, email: 'owner@example.com' });
  assert.equal((await login(forged.join('.'))).statusCode, 403, 'tampered payload must fail the signature check');

  const ok = await login(idToken({ email: 'Owner@Example.com', given_name: 'Mateus' }));
  assert.equal(ok.statusCode, 200);
  assert.match(ok.headers['set-cookie'], /^__Host-adm=.+; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800$/);

  const me = await call(req({ op: 'me', headers: { cookie: cookieOf(ok) } }));
  assert.equal(me.statusCode, 200);
  assert.equal(me.body.email, 'owner@example.com');
});

test('a tampered or expired session cookie is rejected', async () => {
  const { sign, verifySession } = admin._test;
  const s = process.env.ADMIN_SESSION_SECRET;
  assert.ok(verifySession(sign({ email: 'owner@example.com', exp: Date.now() / 1000 + 60 }, s), s));
  assert.equal(verifySession(sign({ email: 'owner@example.com', exp: Date.now() / 1000 - 1 }, s), s), null);
  assert.equal(verifySession(sign({ email: 'owner@example.com', exp: Date.now() / 1000 + 60 }, 'y'.repeat(40)), s), null);
  assert.equal(verifySession(sign({ email: 'intruder@example.com', exp: Date.now() / 1000 + 60 }, s), s), null);
});

test('signed-in requests are proxied to Cloud Run with the server-side secret', async () => {
  const { sign } = admin._test;
  const cookie = '__Host-adm=' + sign({ email: 'owner@example.com', exp: Date.now() / 1000 + 60 }, process.env.ADMIN_SESSION_SECRET);
  upstream = [];
  const res = await call(req({ method: 'PUT', op: 'file', query: { name: 'cv.md', evil: 'x' }, body: { text: 'hi', generation: '5' }, headers: { cookie, 'x-admin': '1', origin: 'https://morgado.tech' } }));
  assert.equal(res.statusCode, 200);
  assert.equal(upstream.length, 1);
  assert.equal(upstream[0].url, 'https://proxy.example/admin/file?name=cv.md');
  assert.equal(upstream[0].opts.method, 'PUT');
  assert.equal(upstream[0].opts.headers['x-knowledge-secret'], 'k-secret');
  assert.deepEqual(JSON.parse(upstream[0].opts.body), { text: 'hi', generation: '5' });
});

// ---------- avatar-proxy/admin.js against an in-memory bucket ----------
function fakeBucket() {
  const objs = new Map(); let gen = 100;
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status });
  const fetchImpl = async (url, opts = {}) => {
    const u = new URL(url), m = opts.method || 'GET', p = decodeURIComponent(u.pathname);
    if (p.startsWith('/upload/')) {
      const name = u.searchParams.get('name'), cur = objs.get(name), want = u.searchParams.get('ifGenerationMatch');
      if (want !== null && String(cur ? cur.generation : 0) !== want) return json({}, 412);
      const o = { name, text: opts.body, generation: String(++gen), updated: new Date().toISOString() };
      objs.set(name, o); return json(o);
    }
    const copy = p.match(/^\/storage\/v1\/b\/b\/o\/(.+)\/copyTo\/b\/b\/o\/(.+)$/);
    if (copy) { const s = objs.get(copy[1]); objs.set(copy[2], { ...s, name: copy[2], generation: String(++gen) }); return json({}); }
    if (p === '/storage/v1/b/b/o') {
      const pre = u.searchParams.get('prefix') || '';
      return json({ items: [...objs.values()].filter(o => o.name.startsWith(pre)).map(o => ({ name: o.name, size: String(o.text.length), updated: o.updated, generation: o.generation })) });
    }
    const name = p.replace('/storage/v1/b/b/o/', ''), o = objs.get(name);
    if (!o) return json({}, 404);
    if (m === 'DELETE') { objs.delete(name); return json({}); }
    if (u.searchParams.get('alt') === 'media') return new Response(o.text);
    return json({ name, generation: o.generation, size: String(o.text.length), updated: o.updated });
  };
  return { objs, fetchImpl };
}

function proxyCall(handler, method, path, body, secret = 'k-secret') {
  const r = new EventEmitter();
  Object.assign(r, { method, headers: { 'x-knowledge-secret': secret }, destroy() {} });
  const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = JSON.parse(b || '{}'); this.done(); } };
  const p = new Promise(ok => { res.done = ok; });
  handler(r, res, new URL(path, 'http://x'));
  process.nextTick(() => { if (body !== undefined) r.emit('data', Buffer.from(JSON.stringify(body))); r.emit('end'); });
  return p.then(() => res);
}

test('knowledge file names: only .md/.txt outside the private folders', () => {
  for (const ok of ['cv.md', 'notes/projects.txt', 'Über mich.md'.replace('Ü', 'U')]) assert.ok(isKnowledgeFile(ok), ok);
  for (const bad of ['_history/cv.md/1.bak', '_admin/jobs.json', '../x.md', '/cv.md', 'cv.json', 'a//b.md', '']) assert.ok(!isKnowledgeFile(bad), bad);
});

test('proxy admin API: save keeps a backup, refuses stale writes, stores jobs privately', async () => {
  const { objs, fetchImpl } = fakeBucket();
  let changed = 0;
  const h = createAdmin({ bucket: 'b', secret: 'k-secret', token: async () => 't', onChange: () => changed++, fetchImpl });

  assert.equal((await proxyCall(h, 'GET', '/admin/files', undefined, 'wrong')).statusCode, 401);

  let r = await proxyCall(h, 'PUT', '/admin/file?name=cv.md', { text: 'v1' });
  assert.equal(r.statusCode, 200);
  const g1 = r.body.generation;
  assert.equal((await proxyCall(h, 'PUT', '/admin/file?name=cv.md', { text: 'again' })).statusCode, 409, 'create must not overwrite');

  r = await proxyCall(h, 'PUT', '/admin/file?name=cv.md', { text: 'v2', generation: g1 });
  assert.equal(r.statusCode, 200);
  assert.equal((await proxyCall(h, 'PUT', '/admin/file?name=cv.md', { text: 'stale', generation: g1 })).statusCode, 409);
  assert.equal(changed, 2);

  r = await proxyCall(h, 'GET', '/admin/file?name=cv.md');
  assert.equal(r.body.text, 'v2');
  r = await proxyCall(h, 'GET', '/admin/history?name=cv.md');
  assert.equal(r.body.versions.length, 1);
  r = await proxyCall(h, 'GET', `/admin/version?name=cv.md&id=${r.body.versions[0].id}`);
  assert.equal(r.body.text, 'v1');

  r = await proxyCall(h, 'PUT', '/admin/data?key=jobs', { data: { apps: [{ title: 'Cloud Engineer' }] } });
  assert.equal(r.statusCode, 200);
  assert.ok(objs.has('_admin/jobs.json'));
  r = await proxyCall(h, 'GET', '/admin/files');
  assert.deepEqual(r.body.files.map(f => f.name), ['cv.md'], 'history and job data never show up as knowledge');
  r = await proxyCall(h, 'GET', '/admin/data?key=jobs');
  assert.equal(r.body.data.apps[0].title, 'Cloud Engineer');

  assert.equal((await proxyCall(h, 'GET', '/admin/file?name=../secret.md')).statusCode, 400);
});

test('audit: look-alike emails, wrong issuer and unsigned tokens are refused', async () => {
  const h = { 'x-admin': '1', origin: 'https://morgado.tech' };
  const login = c => call(req({ method: 'POST', op: 'login', body: { credential: c }, headers: h }));
  for (const email of ['owner@example.com.evil.com', 'xowner@example.com', 'owner@example.co', ' owner@example.com'])
    assert.equal((await login(idToken({ email }))).statusCode, 403, email);
  assert.equal((await login(idToken({ email: 'owner@example.com', iss: 'https://evil.example' }))).statusCode, 403);
  const none = [b64({ alg: 'none', kid: 'k1' }), b64({ iss: 'accounts.google.com', aud: process.env.GOOGLE_CLIENT_ID, exp: Date.now() / 1000 + 600, email_verified: true, email: 'owner@example.com' }), ''].join('.');
  assert.equal((await login(none)).statusCode, 403);
});

test('audit: writes without a proper Origin are refused (missing, "null", http)', async () => {
  for (const origin of [undefined, 'null', 'http://morgado.tech', 'not a url'])
    assert.equal((await call(req({ method: 'POST', op: 'logout', headers: { 'x-admin': '1', ...(origin ? { origin } : {}) } }))).statusCode, 403, String(origin));
});

test('audit: missing env vars fail closed', async () => {
  const saved = { ...process.env };
  try {
    const { sign } = admin._test;
    const cookie = '__Host-adm=' + sign({ email: 'owner@example.com', exp: Date.now() / 1000 + 60 }, process.env.ADMIN_SESSION_SECRET);
    delete process.env.ADMIN_EMAIL;
    assert.equal((await call(req({ op: 'files', headers: { cookie } }))).statusCode, 401);
    process.env.ADMIN_EMAIL = saved.ADMIN_EMAIL; delete process.env.ADMIN_SESSION_SECRET;
    assert.equal((await call(req({ op: 'files', headers: { cookie } }))).statusCode, 401);
    process.env.ADMIN_SESSION_SECRET = 'short';
    assert.equal((await call(req({ op: 'files', headers: { cookie } }))).statusCode, 401);
    const h = { 'x-admin': '1', origin: 'https://morgado.tech' };
    assert.equal((await call(req({ method: 'POST', op: 'login', body: { credential: idToken({ email: 'owner@example.com' }) }, headers: h }))).statusCode, 503);
  } finally { Object.assign(process.env, saved); }
});

test('audit: bucket names cannot escape into _history/_admin or other paths', () => {
  for (const n of ['_admin/jobs.md', '_history/cv.md/x.md', '../cv.md', 'a/../b.md', '/cv.md', 'a//b.md', 'cv.md\n', 'cv.json', 'cv.md?x=1', 'cv%2e.md'])
    assert.equal(isKnowledgeFile(n), false, JSON.stringify(n));
  assert.equal(isKnowledgeFile('cv.md'), true);
});
