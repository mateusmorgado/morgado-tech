// GET /api/github  ->  { user, total, from, to, days: [[date, count, level], ...], checked }
// Feeds the GitHub contribution grid in the Skills section.
// Source: the public contribution calendar on github.com (same data as the profile page),
// or, if GITHUB_TOKEN is set, the GraphQL contributionsCollection (needs no scopes for public data).
// Cached in memory for an hour and at the edge for an hour, so GitHub sees at most a few requests a day.
const USER = 'mateusmorgado';
const TTL = 3600_000;
let cache = { at: 0, data: null };

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

async function viaGraphQL(token) {
  const query = `query($u:String!){user(login:$u){contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}}}`;
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: 'bearer ' + token, 'content-type': 'application/json', 'user-agent': 'morgado.tech' },
    body: JSON.stringify({ query, variables: { u: USER } }),
    signal: AbortSignal.timeout(9000)
  });
  if (!r.ok) throw new Error('graphql ' + r.status);
  const j = await r.json();
  const cal = j?.data?.user?.contributionsCollection?.contributionCalendar;
  if (!cal) throw new Error('graphql empty');
  const days = cal.weeks.flatMap(w => w.contributionDays).map(d => [d.date, d.contributionCount, LEVEL[d.contributionLevel] ?? 0]);
  return { total: cal.totalContributions, days };
}

async function viaPage() {
  const r = await fetch(`https://github.com/users/${USER}/contributions`, {
    headers: { 'user-agent': 'Mozilla/5.0 (morgado.tech contribution grid)', accept: 'text/html' },
    signal: AbortSignal.timeout(9000)
  });
  if (!r.ok) throw new Error('page ' + r.status);
  const html = await r.text();
  // counts live in <tool-tip for="contribution-day-component-W-D">3 contributions on …</tool-tip>
  const counts = {};
  for (const m of html.matchAll(/<tool-tip\b[^>]*\bfor="([^"]+)"[^>]*>([^<]*)<\/tool-tip>/g)) {
    const n = m[2].match(/^\s*(\d[\d,]*)\s+contribution/);
    counts[m[1]] = n ? parseInt(n[1].replace(/,/g, ''), 10) : 0;
  }
  const days = [];
  for (const m of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const tag = m[0], attr = k => (tag.match(new RegExp('\\b' + k + '="([^"]*)"')) || [])[1];
    const date = attr('data-date'), id = attr('id'), level = +attr('data-level') || 0;
    days.push([date, id in counts ? counts[id] : (level ? null : 0), level]);
  }
  if (days.length < 300) throw new Error('page parse ' + days.length);
  days.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const t = html.match(/([\d,]+)\s+contributions?\s+in the last year/);
  const total = t ? parseInt(t[1].replace(/,/g, ''), 10) : days.reduce((s, d) => s + (d[1] || 0), 0);
  return { total, days };
}

module.exports = async (req, res) => {
  try {
    if (!cache.data || Date.now() - cache.at > TTL) {
      const token = process.env.GITHUB_TOKEN;
      let d;
      try { d = token ? await viaGraphQL(token) : await viaPage(); }
      catch (e) { if (!token) throw e; d = await viaPage(); }
      cache = { at: Date.now(), data: { user: USER, total: d.total, from: d.days[0][0], to: d.days[d.days.length - 1][0], days: d.days, checked: new Date().toISOString() } };
    }
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    res.status(200).json(cache.data);
  } catch (e) {
    if (cache.data) { res.setHeader('Cache-Control', 'public, s-maxage=300'); return res.status(200).json(cache.data); }
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'unavailable' });
  }
};
