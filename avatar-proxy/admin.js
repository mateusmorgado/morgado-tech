// Admin storage API for morgado.tech/admin, served by the avatar proxy on Cloud Run.
// Only the Vercel function api/admin.js calls it (after Google sign-in), with the shared x-knowledge-secret.
//
//   GET    /admin/files                    knowledge files: [{ name, size, updated, generation }]
//   GET    /admin/file?name=cv.md          { name, text, generation }
//   PUT    /admin/file?name=cv.md          body { text, generation? }  saves; the old version goes to _history/ first
//   DELETE /admin/file?name=cv.md&generation=..  removes it (a copy stays in _history/)
//   GET    /admin/history?name=cv.md       older versions, newest first: [{ id, size, saved }]
//   GET    /admin/version?name=cv.md&id=.. { text } of one older version
//   GET    /admin/data?key=jobs            private JSON blob (job tracker) from _admin/<key>.json
//   PUT    /admin/data?key=jobs            body { data, generation? }
//
// Objects under _history/ and _admin/ are never fed to the chat (see isKnowledgeFile).
const crypto = require('crypto');

const API = 'https://storage.googleapis.com/storage/v1/b';
const UPLOAD = 'https://storage.googleapis.com/upload/storage/v1/b';
const MAX_TEXT = 200_000;          // bytes per knowledge file
const MAX_DATA = 500_000;          // bytes per JSON blob
const KEEP_VERSIONS = 30;          // history entries kept per file

// A knowledge file: .md/.txt, not in an underscore folder, no path tricks.
function isKnowledgeFile(name) {
  return typeof name === 'string'
    && /^[\w\-. /]{1,140}\.(md|txt)$/i.test(name)
    && !name.startsWith('_') && !name.startsWith('/') && !name.includes('..') && !name.includes('//');
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(Object.assign(new Error('too_large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (_) { reject(Object.assign(new Error('bad_json'), { status: 400 })); } });
    req.on('error', reject);
  });
}

const fail = (status, error) => Object.assign(new Error(error), { status });

function createAdmin({ bucket, secret, token, onChange = () => {}, fetchImpl = fetch }) {
  const enc = encodeURIComponent;

  async function gcs(url, opts = {}) {
    const r = await fetchImpl(url, { ...opts, headers: { Authorization: 'Bearer ' + await token(), ...(opts.headers || {}) } });
    if (r.status === 412) throw fail(409, 'conflict');
    if (r.status === 404) throw fail(404, 'not_found');
    if (r.status === 403 || r.status === 401) throw fail(502, 'storage_forbidden');
    if (!r.ok) throw fail(502, 'storage_error');
    return r;
  }

  async function list(prefix) {
    const out = []; let page = '';
    do {
      const r = await gcs(`${API}/${bucket}/o?maxResults=1000&prefix=${enc(prefix)}&fields=items(name,size,updated,generation),nextPageToken${page ? '&pageToken=' + enc(page) : ''}`);
      const j = await r.json();
      out.push(...(j.items || []));
      page = j.nextPageToken || '';
    } while (page);
    return out;
  }

  async function meta(name) {
    try { return await (await gcs(`${API}/${bucket}/o/${enc(name)}?fields=name,generation,size,updated`)).json(); }
    catch (e) { if (e.status === 404) return null; throw e; }
  }

  async function read(name) {
    const m = await meta(name);
    if (!m) throw fail(404, 'not_found');
    const r = await gcs(`${API}/${bucket}/o/${enc(name)}?alt=media&generation=${m.generation}`);
    return { text: await r.text(), generation: m.generation };
  }

  // ifGeneration: '0' = must not exist yet, a number = must still be that version, undefined = overwrite.
  async function write(name, body, type, ifGeneration) {
    const cond = ifGeneration !== undefined ? `&ifGenerationMatch=${enc(ifGeneration)}` : '';
    const r = await gcs(`${UPLOAD}/${bucket}/o?uploadType=media&name=${enc(name)}${cond}`, {
      method: 'POST', headers: { 'Content-Type': type }, body,
    });
    return (await r.json()).generation;
  }

  async function backup(name, generation) {
    const id = new Date().toISOString().replace(/[:.]/g, '-');
    await gcs(`${API}/${bucket}/o/${enc(name)}/copyTo/b/${bucket}/o/${enc(`_history/${name}/${id}.bak`)}?sourceGeneration=${generation}`, { method: 'POST' });
    const old = (await list(`_history/${name}/`)).map(o => o.name).sort().reverse().slice(KEEP_VERSIONS);
    await Promise.all(old.map(n => gcs(`${API}/${bucket}/o/${enc(n)}`, { method: 'DELETE' }).catch(() => {})));
  }

  const send = (res, status, obj) => {
    res.statusCode = status;
    res.setHeader('content-type', 'application/json');
    res.setHeader('cache-control', 'no-store');
    res.end(JSON.stringify(obj));
  };

  return async function handle(req, res, u) {
    if (!secret || !safeEqual(req.headers['x-knowledge-secret'], secret)) return send(res, 401, { error: 'unauthorized' });
    if (!bucket) return send(res, 503, { error: 'no_bucket' });
    const route = u.pathname.slice('/admin/'.length);
    const name = u.searchParams.get('name') || '';
    try {
      if (route === 'files' && req.method === 'GET') {
        const files = (await list('')).filter(o => isKnowledgeFile(o.name))
          .map(o => ({ name: o.name, size: +o.size, updated: o.updated, generation: o.generation, readByChat: !/readme/i.test(o.name) }))
          .sort((a, b) => a.name.localeCompare(b.name));
        return send(res, 200, { files });
      }

      if (route === 'file') {
        if (!isKnowledgeFile(name)) return send(res, 400, { error: 'bad_name' });
        if (req.method === 'GET') return send(res, 200, { name, ...(await read(name)) });
        if (req.method === 'PUT') {
          const body = await readBody(req, MAX_TEXT * 2);
          if (typeof body.text !== 'string') return send(res, 400, { error: 'bad_text' });
          if (Buffer.byteLength(body.text) > MAX_TEXT) return send(res, 413, { error: 'too_large' });
          const current = await meta(name);
          const expected = body.generation ? String(body.generation) : '0';
          if ((current ? current.generation : '0') !== expected) return send(res, 409, { error: 'conflict' });
          if (current) await backup(name, current.generation);
          const generation = await write(name, body.text, 'text/markdown; charset=utf-8', expected);
          onChange();
          return send(res, 200, { name, generation });
        }
        if (req.method === 'DELETE') {
          const current = await meta(name);
          if (!current) return send(res, 404, { error: 'not_found' });
          if (current.generation !== u.searchParams.get('generation')) return send(res, 409, { error: 'conflict' });
          await backup(name, current.generation);
          await gcs(`${API}/${bucket}/o/${enc(name)}?ifGenerationMatch=${current.generation}`, { method: 'DELETE' });
          onChange();
          return send(res, 200, { ok: true });
        }
      }

      if (route === 'history' && req.method === 'GET') {
        if (!isKnowledgeFile(name)) return send(res, 400, { error: 'bad_name' });
        const versions = (await list(`_history/${name}/`))
          .map(o => ({ id: o.name.split('/').pop().replace(/\.bak$/, ''), size: +o.size, saved: o.updated }))
          .sort((a, b) => b.id.localeCompare(a.id));
        return send(res, 200, { versions });
      }

      if (route === 'version' && req.method === 'GET') {
        const id = u.searchParams.get('id') || '';
        if (!isKnowledgeFile(name) || !/^[\dTZ-]{10,40}$/.test(id)) return send(res, 400, { error: 'bad_name' });
        return send(res, 200, { text: (await read(`_history/${name}/${id}.bak`)).text });
      }

      if (route === 'data') {
        const key = u.searchParams.get('key') || '';
        if (!/^[a-z][a-z0-9-]{0,30}$/.test(key)) return send(res, 400, { error: 'bad_key' });
        const obj = `_admin/${key}.json`;
        if (req.method === 'GET') {
          try {
            const { text, generation } = await read(obj);
            return send(res, 200, { data: JSON.parse(text), generation });
          } catch (e) {
            if (e.status === 404) return send(res, 200, { data: null, generation: '0' });
            throw e;
          }
        }
        if (req.method === 'PUT') {
          const body = await readBody(req, MAX_DATA * 2);
          const text = JSON.stringify(body.data ?? null);
          if (Buffer.byteLength(text) > MAX_DATA) return send(res, 413, { error: 'too_large' });
          const generation = await write(obj, text, 'application/json', String(body.generation || '0'));
          return send(res, 200, { generation });
        }
      }

      return send(res, 404, { error: 'not_found' });
    } catch (e) {
      if (!e.status) console.error('admin', e);
      return send(res, e.status || 500, { error: e.status ? e.message : 'server_error' });
    }
  };
}

module.exports = { createAdmin, isKnowledgeFile, safeEqual };
