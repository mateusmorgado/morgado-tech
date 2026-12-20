// Shared limits for the live avatar, kept in the same Upstash Redis as the Vercel functions,
// so they hold across every Cloud Run instance and restart.
// Env: UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN (or KV_REST_API_URL + KV_REST_API_TOKEN).
// Without them, or when Redis does not answer, it falls back to per-instance memory counters.
const crypto = require('crypto');

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || '';
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || '';
const P = 'pf:avatar:';
const DAY_TTL = 90000;

// KEYS: live sessions (sorted set, score = expiry ms), sessions today, sessions today for this IP
// ARGV: now ms, expiry ms, session id, max concurrent, max per day, max per IP per day, day ttl
// Returns 0 when allowed, 1 = too many live, 2 = daily cap, 3 = IP daily cap.
const ALLOW = `
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[4]) then return 1 end
if tonumber(redis.call('GET', KEYS[2]) or '0') >= tonumber(ARGV[5]) then return 2 end
if tonumber(redis.call('GET', KEYS[3]) or '0') >= tonumber(ARGV[6]) then return 3 end
redis.call('ZADD', KEYS[1], ARGV[2], ARGV[3])
redis.call('EXPIRE', KEYS[1], 3600)
for i = 2, 3 do
  if redis.call('INCR', KEYS[i]) == 1 then redis.call('EXPIRE', KEYS[i], ARGV[7]) end
end
return 0`;

// Same keys; removes the session and, when refund = 1, gives its daily slots back.
const RELEASE = `
redis.call('ZREM', KEYS[1], ARGV[1])
if ARGV[2] == '1' then
  for i = 2, 3 do
    if tonumber(redis.call('GET', KEYS[i]) or '0') > 0 then redis.call('DECR', KEYS[i]) end
  end
end
return 0`;

const hashIp = ip => crypto.createHash('sha256').update('morgado.tech:' + ip).digest('base64url').slice(0, 16);
const today = () => new Date().toISOString().slice(0, 10);
const keys = (ip, d = today()) => [P + 'live', P + 'day:' + d, P + 'ip:' + hashIp(ip) + ':' + d];

async function redis(cmd) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(2000),
  });
  if (!r.ok) throw new Error('redis ' + r.status);
  const j = await r.json();
  if (j.error) throw new Error('redis ' + j.error);
  return j.result;
}

function createLimits({ maxConcurrent, maxPerDay, maxPerIpDay, sessionSeconds }) {
  // memory fallback (per instance)
  let day = today(), total = 0;
  const perIp = new Map(), live = new Set();
  const memAllow = (ip, id) => {
    const d = today();
    if (d !== day) { day = d; total = 0; perIp.clear(); }
    if (live.size >= maxConcurrent) return 1;
    if (total >= maxPerDay) return 2;
    if ((perIp.get(ip) || 0) >= maxPerIpDay) return 3;
    total++; perIp.set(ip, (perIp.get(ip) || 0) + 1); live.add(id);
    return 0;
  };
  const memRelease = (ip, id, refund) => {
    live.delete(id);
    if (!refund) return;
    total = Math.max(0, total - 1);
    const n = (perIp.get(ip) || 0) - 1;
    if (n > 0) perIp.set(ip, n); else perIp.delete(ip);
  };

  const shared = Boolean(URL_ && TOKEN);
  const where = new Map();   // session id -> { ip, day, mem }

  // Resolves to { ok, id, reason }
  async function allow(ip) {
    const id = crypto.randomUUID();
    const d = today();
    let code, mem = !shared;
    if (shared) {
      try {
        const now = Date.now(), exp = now + (sessionSeconds + 60) * 1000;
        code = Number(await redis(['EVAL', ALLOW, '3', ...keys(ip, d),
          String(now), String(exp), id, String(maxConcurrent), String(maxPerDay), String(maxPerIpDay), String(DAY_TTL)]));
      } catch (e) {
        console.error('limits: redis unavailable, using memory', e.message);
        mem = true;
      }
    }
    if (mem) code = memAllow(ip, id);
    if (code) return { ok: false, reason: ['', 'live', 'day', 'ip_day'][code] || 'busy' };
    where.set(id, { ip, day: d, mem });
    return { ok: true, id };
  }

  // refund = true when the session never really started (upstream failed before setup)
  async function release(id, refund) {
    const s = where.get(id);
    if (!s) return;
    where.delete(id);
    if (s.mem) return memRelease(s.ip, id, refund);
    try { await redis(['EVAL', RELEASE, '3', ...keys(s.ip, s.day), id, refund ? '1' : '0']); }
    catch (e) { console.error('limits: release failed (expires on its own)', e.message); }
  }

  return { allow, release, shared };
}

module.exports = { createLimits, hashIp };
