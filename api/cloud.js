// GET /api/cloud  ->  { checked, probes: {avatar, photos}, cost, calls }
// Feeds the "Cloud" panel on the site.
//   probes: server-side health checks of the public Google Cloud endpoints (status code + latency).
//   cost:   monthly spend per service from the Cloud Billing export in BigQuery, if configured:
//             GCP_BILLING_TABLE      project.dataset.gcp_billing_export_v1_XXXXXX (or ..._v1_* before the table exists)
//             GCP_BILLING_SA_JSON    service account key (BigQuery Job User + Data Viewer on the dataset);
//                                    falls back to GCP_MONITORING_SA_JSON
//           Without them cost is null and the panel shows the cost guardrails instead.
//   calls:  Cloud Run request counts for the last 30 days from Cloud Monitoring, if configured:
//             GCP_MONITORING_PROJECTS  comma-separated project IDs to count (e.g. "proj-a,proj-b")
//             GCP_MONITORING_SA_JSON   service account key with "Monitoring Viewer" in each of those projects
//                                      (optional: falls back to GCP_BILLING_SA_JSON, then that account needs the role)
//           Without them calls is null and the panel hides the calls card.
// Nothing returned here contains project, billing account or resource IDs: only service names,
// months and amounts rounded to cents. Responses are cached at the edge for 5 minutes.
const crypto = require('crypto');

const NEXTTRAM_STATS = 'https://app.nexttram.morgado.tech/api/stats';
const PROBES = {
  avatar: 'https://mateus-avatar-ifiiz3xuoq-ez.a.run.app/health',
  photos: 'https://storage.googleapis.com/storage/v1/b/morgado-geo-photos/o?maxResults=1&fields=kind'
};
const COST_TTL = 6 * 3600_000;
const CALLS_TTL = 3600_000;
const CALLS_DAYS = 30;
let costCache = { at: 0, data: null };
let callsCache = { at: 0, data: null };
const tokenCache = {};

async function probe(url) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(9000), headers: { 'user-agent': 'morgado.tech health check' } });
    await r.arrayBuffer().catch(() => {});
    return { up: r.status < 500, code: r.status, ms: Date.now() - t0 };
  } catch (e) {
    return { up: false, code: 0, ms: Date.now() - t0 };
  }
}

const b64u = b => Buffer.from(b).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
async function accessToken(sa, scope = 'https://www.googleapis.com/auth/bigquery.readonly') {
  const key = sa.client_email + ' ' + scope, hit = tokenCache[key];
  if (hit && Date.now() < hit.exp - 60_000) return hit.token;
  const now = Math.floor(Date.now() / 1000);
  const head = b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64u(JSON.stringify({ iss: sa.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${claim}`).sign(sa.private_key);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${b64u(sig)}` })
  });
  if (!r.ok) throw new Error('token ' + r.status);
  const j = await r.json();
  tokenCache[key] = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return j.access_token;
}

async function cost() {
  const table = process.env.GCP_BILLING_TABLE, saJson = process.env.GCP_BILLING_SA_JSON || process.env.GCP_MONITORING_SA_JSON;
  if (!table || !saJson) return null;
  if (!/^[\w-]+\.[\w-]+\.[\w-]+\*?$/.test(table)) throw new Error('bad table');
  if (costCache.data && Date.now() - costCache.at < COST_TTL) return costCache.data;
  const sa = JSON.parse(saJson);
  const token = await accessToken(sa);
  const query = `
    SELECT invoice.month AS month, service.description AS service, ANY_VALUE(currency) AS currency,
           ROUND(SUM(cost), 2) AS gross,
           ROUND(SUM(cost) + SUM(IFNULL((SELECT SUM(c.amount) FROM UNNEST(credits) c), 0)), 2) AS net
    FROM \`${table}\`
    WHERE invoice.month >= FORMAT_DATE('%Y%m', DATE_SUB(DATE_TRUNC(CURRENT_DATE(), MONTH), INTERVAL 5 MONTH))
      AND service.description != 'Invoice' -- account-level charges (not usage) stay off the card
    GROUP BY month, service ORDER BY month, service`;
  const r = await fetch(`https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(sa.project_id)}/queries`, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, useLegacySql: false, timeoutMs: 20000 }), signal: AbortSignal.timeout(25000)
  });
  if (!r.ok) throw new Error('bq ' + r.status);
  const j = await r.json();
  const rows = (j.rows || []).map(x => x.f.map(c => c.v));
  const months = {}; let currency = 'EUR';
  for (const [month, service, cur, gross, net] of rows) {
    currency = cur || currency;
    const m = months[month] ||= { month, gross: 0, net: 0, services: {} };
    m.gross += +gross; m.net += +net; m.services[service] = Math.round(((m.services[service] || 0) + +gross) * 100) / 100;
  }
  const list = Object.values(months).sort((a, b) => a.month.localeCompare(b.month))
    .map(m => ({ ...m, gross: Math.round(m.gross * 100) / 100, net: Math.max(0, Math.round(m.net * 100) / 100) }));
  const data = { currency, months: list };
  costCache = { at: Date.now(), data };
  return data;
}

// Cloud Run requests per service and per day (rolling 24 h buckets ending now), summed over all configured projects.
async function calls() {
  const projects = (process.env.GCP_MONITORING_PROJECTS || '').split(',').map(p => p.trim()).filter(Boolean);
  const saJson = process.env.GCP_MONITORING_SA_JSON || process.env.GCP_BILLING_SA_JSON;
  if (!projects.length || !saJson) return null;
  if (!projects.every(p => /^[a-z][a-z0-9-]{4,29}$/.test(p))) throw new Error('bad project id');
  if (callsCache.data && Date.now() - callsCache.at < CALLS_TTL) return callsCache.data;
  const token = await accessToken(JSON.parse(saJson), 'https://www.googleapis.com/auth/monitoring.read');
  const end = new Date(), start = new Date(end - CALLS_DAYS * 86400_000);
  const daily = new Array(CALLS_DAYS).fill(0), perService = {};
  // One project failing (missing role, wrong ID) must not hide the others: log it and keep going.
  let failed = 0;
  await Promise.all(projects.map(project => countProject(project).catch(e => { failed++; console.error('calls', e.message); })));
  if (failed === projects.length) throw new Error('all projects failed');
  async function countProject(project) {
    let pageToken = '';
    do {
      const q = new URLSearchParams({
        filter: 'metric.type="run.googleapis.com/request_count" AND resource.type="cloud_run_revision"',
        'interval.startTime': start.toISOString(), 'interval.endTime': end.toISOString(),
        'aggregation.alignmentPeriod': '86400s', 'aggregation.perSeriesAligner': 'ALIGN_SUM',
        'aggregation.crossSeriesReducer': 'REDUCE_SUM', 'aggregation.groupByFields': 'resource.labels.service_name'
      });
      if (pageToken) q.set('pageToken', pageToken);
      const r = await fetch(`https://monitoring.googleapis.com/v3/projects/${project}/timeSeries?${q}`, {
        headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000)
      });
      if (!r.ok) {
        const e = await r.json().catch(() => ({}));
        throw new Error(`monitoring ${r.status} for ${project}: ${(e.error && e.error.message || '').slice(0, 300)}`);
      }
      const j = await r.json();
      for (const ts of j.timeSeries || []) {
        const name = (ts.resource && ts.resource.labels && ts.resource.labels.service_name) || 'unknown';
        for (const pt of ts.points || []) {
          const n = +(pt.value.int64Value || pt.value.doubleValue || 0);
          const ago = Math.floor((end - new Date(pt.interval.endTime)) / 86400_000);
          if (ago >= 0 && ago < CALLS_DAYS) daily[CALLS_DAYS - 1 - ago] += n;
          perService[name] = (perService[name] || 0) + n;
        }
      }
      pageToken = j.nextPageToken || '';
    } while (pageToken);
  }
  return finish(perService, daily, failed);
}

// NextTram runs on Vercel, not Cloud Run: it counts its assistant calls itself (MCP, Alexa, Siri).
async function nextTramCalls() {
  const r = await fetch(NEXTTRAM_STATS, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error('nexttram ' + r.status);
  const j = await r.json();
  return Array.isArray(j.daily) && j.daily.length === CALLS_DAYS ? j : null;
}

// Cloud Run counts (if configured) plus NextTram's own counts, as one list for the Calls card.
async function allCalls() {
  const [gcp, nt] = await Promise.all([
    calls().catch(e => { console.error('calls', e.message); return null; }),
    nextTramCalls().catch(e => { console.error('calls', e.message); return null; })
  ]);
  if (!nt) return gcp;
  const per = Object.fromEntries((gcp ? gcp.services : []).map(s => [s.name, s.count]));
  const daily = gcp ? gcp.daily.slice() : new Array(CALLS_DAYS).fill(0);
  for (const s of nt.services || []) if (s.count) per[s.name] = (per[s.name] || 0) + s.count;
  nt.daily.forEach((n, i) => { daily[i] += Number(n) || 0; });
  return finish(per, daily, 1);
}

function finish(perService, daily, failed) {
  const services = Object.entries(perService).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  const data = { days: CALLS_DAYS, total: services.reduce((s, x) => s + x.count, 0), services, daily };
  if (!failed) callsCache = { at: Date.now(), data }; // retry failed projects on the next request
  return data;
}

module.exports = async (req, res) => {
  if (req.method !== 'GET') return res.status(405).end();
  const [avatar, photos, c, k] = await Promise.all([
    probe(PROBES.avatar), probe(PROBES.photos),
    cost().catch(e => { console.error('cost', e.message); return null; }),
    allCalls()
  ]);
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=900');
  res.status(200).json({ checked: new Date().toISOString(), probes: { avatar, photos }, cost: c, calls: k });
};
