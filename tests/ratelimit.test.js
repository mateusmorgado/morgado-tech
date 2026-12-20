const test = require('node:test');
const assert = require('node:assert');
const { hit, keysFor, hashIp } = require('../lib/ratelimit');
const { createLimits } = require('../avatar-proxy/limits');

test('memory fallback blocks at the first full window and names it', async () => {
  const rules = [
    { name: 'ip_minute', limit: 2, seconds: 60, perIp: true },
    { name: 'all_day', limit: 3, seconds: 86400 },
  ];
  assert.equal(await hit('t1', '198.51.100.1', rules), null);
  assert.equal(await hit('t1', '198.51.100.1', rules), null);
  assert.equal(await hit('t1', '198.51.100.1', rules), 'ip_minute');
  assert.equal(await hit('t1', '198.51.100.2', rules), null);
  assert.equal(await hit('t1', '198.51.100.3', rules), 'all_day');
});

test('keys never contain the raw IP', () => {
  const [k] = keysFor('chat', '203.0.113.7', [{ name: 'ip_minute', limit: 1, seconds: 60, perIp: true }]);
  assert.ok(!k.includes('203.0.113.7'));
  assert.ok(k.includes(hashIp('203.0.113.7')));
});

test('avatar limits: concurrency, per-IP day cap and refunds', async () => {
  const l = createLimits({ maxConcurrent: 1, maxPerDay: 5, maxPerIpDay: 2, sessionSeconds: 60 });
  const a = await l.allow('192.0.2.1');
  assert.ok(a.ok);
  assert.deepEqual(await l.allow('192.0.2.2'), { ok: false, reason: 'live' });
  await l.release(a.id, true);                       // failed start: slot given back
  const b = await l.allow('192.0.2.1'); assert.ok(b.ok); await l.release(b.id, false);
  const c = await l.allow('192.0.2.1'); assert.ok(c.ok); await l.release(c.id, false);
  assert.deepEqual(await l.allow('192.0.2.1'), { ok: false, reason: 'ip_day' });
  assert.ok((await l.allow('192.0.2.9')).ok);
});
