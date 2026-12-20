// Shared rate limits for the Vercel functions (api/chat.js, api/tts.js).
// Counters live in Upstash Redis (Vercel Marketplace store, REST API), so every function instance
// and region sees the same numbers. Env: KV_REST_API_URL + KV_REST_API_TOKEN (set by Vercel when the
// store is connected) or UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN.
// Without those env vars, or if Redis does not answer within 1.5 s, it falls back to per-instance
// counters in memory, so the site keeps working.
// IPs are stored only as a short salted hash.
const crypto = require('crypto');

const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
const PREFIX = 'pf:rl:';

// Fixed windows: check every window first, then count the request in all of them, atomically.
// Returns 0 when allowed, otherwise the 1-based index of the first window that is full.
const SCRIPT = `
for i = 1, #KEYS do
  if tonumber(redis.call('GET', KEYS[i]) or '0') >= tonumber(ARGV[2 * i - 1]) then return i end
end
for i = 1, #KEYS do
  if redis.call('INCR', KEYS[i]) == 1 then redis.call('EXPIRE', KEYS[i], ARGV[2 * i]) end
end
return 0`;

const hashIp = ip => crypto.createHash('sha256').update('morgado.tech:' + ip).digest('base64url').slice(0, 16);
const clientIp = req => (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';

// rules: [{ name, limit, seconds, perIp }]  (seconds = window length: 60, 86400, ...)
function keysFor(scope, ip, rules, now = Date.now()) {
  const h = hashIp(ip);
  return rules.map(r => {
    const slot = Math.floor(now / 1000 / r.seconds);
    return `${PREFIX}${scope}:${r.name}:${r.perIp ? h : 'all'}:${slot}`;
  });
}

const mem = new Map();   // key -> { n, exp }
function memCheck(keys, rules) {
  const now = Date.now();
  if (mem.size > 2000) for (const [k, v] of mem) if (v.exp < now) mem.delete(k);
  for (let i = 0; i < keys.length; i++) {
    const e = mem.get(keys[i]);
    if (e && e.exp > now && e.n >= rules[i].limit) return i + 1;
  }
  for (let i = 0; i < keys.length; i++) {
    const e = mem.get(keys[i]);
    if (e && e.exp > now) e.n++;
    else mem.set(keys[i], { n: 1, exp: now + rules[i].seconds * 1000 });
  }
  return 0;
}

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(1500),
  });
  if (!r.ok) throw new Error('redis ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error('redis ' + j.error);
  return j.result;
}

// Resolves to null when allowed, or to the name of the rule that blocked the request.
async function hit(scope, ip, rules) {
  const keys = keysFor(scope, ip, rules);
  let blocked;
  if (URL_ && TOKEN) {
    try {
      const args = rules.flatMap(r => [String(r.limit), String(r.seconds + 60)]);
      blocked = Number(await redis(['EVAL', SCRIPT, String(keys.length), ...keys, ...args]));
    } catch (e) {
      console.error('ratelimit: redis unavailable, using memory', e.message);
      blocked = memCheck(keys, rules);
    }
  } else {
    blocked = memCheck(keys, rules);
  }
  return blocked ? rules[blocked - 1].name : null;
}

const MIN = 60, DAY = 86400;
const LIMITS = {
  // Every /api/chat request (presets cost 0 tokens but still count). The live avatar also asks
  // /api/chat once per turn for its cards, so the minute window leaves room for that.
  chat: [
    { name: 'ip_minute', limit: 10, seconds: MIN, perIp: true },
    { name: 'ip_day', limit: 80, seconds: DAY, perIp: true },
  ],
  // Only requests that really call Gemini (free questions + avatar card companion).
  gemini: [{ name: 'all_day', limit: 600, seconds: DAY }],
  // Voice replies (ElevenLabs credits).
  tts: [
    { name: 'ip_minute', limit: 6, seconds: MIN, perIp: true },
    { name: 'ip_day', limit: 30, seconds: DAY, perIp: true },
    { name: 'all_day', limit: 150, seconds: DAY },
  ],
};

module.exports = { hit, clientIp, LIMITS, keysFor, hashIp, shared: Boolean(URL_ && TOKEN) };
