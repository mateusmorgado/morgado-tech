// GET /api/gh-profile  ->  { login, name, avatar, bio, location, followers, following, repos, pinned: [{ name, desc, lang, color, stars }], checked }
// Feeds the GitHub profile hover preview (assets/doc-preview.js) on the github.com/mateusmorgado link.
// Profile numbers come from the public REST API; pinned repositories are read from the public profile page
// (falls back to the most recently pushed own repos). Cached for six hours in memory and at the edge.
const USER = 'mateusmorgado';
const TTL = 6 * 3600_000;
let cache = { at: 0, data: null };

const H = { 'user-agent': 'morgado.tech profile preview', accept: 'application/vnd.github+json' };
const get = (url, accept) => fetch(url, { headers: accept ? { ...H, accept } : H, signal: AbortSignal.timeout(8000) });
const txt = (s) => (s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, '’').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

async function pinnedFromPage() {
  const r = await get(`https://github.com/${USER}`, 'text/html');
  if (!r.ok) throw new Error('page ' + r.status);
  const html = await r.text();
  const out = [];
  for (const part of html.split('pinned-item-list-item-content').slice(1)) {
    const name = (part.match(/<span class="repo"[^>]*>([^<]+)<\/span>/) || [])[1];
    if (!name) continue;
    const desc = txt((part.match(/<p class="pinned-item-desc[^"]*"[^>]*>([\s\S]*?)<\/p>/) || [])[1]);
    const lang = (part.match(/itemprop="programmingLanguage">([^<]+)</) || [])[1] || null;
    const color = (part.match(/repo-language-color"[^>]*style="background-color:\s*(#[0-9a-fA-F]{3,8})/) || [])[1] || null;
    const stars = +((part.match(/\/stargazers"[^>]*>[\s\S]*?<\/svg>\s*([\d,]+)/) || [])[1] || '0').replace(/,/g, '');
    out.push({ name: txt(name), desc, lang, color, stars });
    if (out.length === 6) break;
  }
  return out;
}

async function pinnedFromApi() {
  const r = await get(`https://api.github.com/users/${USER}/repos?per_page=100&sort=pushed`);
  if (!r.ok) throw new Error('repos ' + r.status);
  return (await r.json()).filter((x) => !x.fork && x.name.toLowerCase() !== USER.toLowerCase()).slice(0, 4)
    .map((x) => ({ name: x.name, desc: x.description || '', lang: x.language, color: null, stars: x.stargazers_count }));
}

module.exports = async (req, res) => {
  try {
    if (!cache.data || Date.now() - cache.at > TTL) {
      const [u, pin] = await Promise.allSettled([
        get(`https://api.github.com/users/${USER}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error('user ' + r.status)))),
        pinnedFromPage().then((p) => (p.length ? p : pinnedFromApi())).catch(() => pinnedFromApi())
      ]);
      if (u.status !== 'fulfilled' && pin.status !== 'fulfilled') throw new Error('unavailable');
      const p = u.status === 'fulfilled' ? u.value : {};
      cache = { at: Date.now(), data: {
        login: p.login || USER, name: p.name || null, avatar: p.avatar_url || null, bio: p.bio || null,
        location: p.location || null, followers: p.followers ?? null, following: p.following ?? null, repos: p.public_repos ?? null,
        pinned: pin.status === 'fulfilled' ? pin.value : [], checked: new Date().toISOString()
      } };
    }
    res.setHeader('Cache-Control', 'public, s-maxage=21600, stale-while-revalidate=86400');
    res.status(200).json(cache.data);
  } catch (e) {
    if (cache.data) { res.setHeader('Cache-Control', 'public, s-maxage=300'); return res.status(200).json(cache.data); }
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'unavailable' });
  }
};
