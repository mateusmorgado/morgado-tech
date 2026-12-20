// Static checks on the published pages: SEO files, structured data and local links.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = read('index.html');

test('robots.txt allows crawling, hides the API and points to the sitemap', () => {
  const robots = read('robots.txt');
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Disallow: \/api\/$/m);
  assert.match(robots, /^Sitemap: https:\/\/morgado\.tech\/sitemap\.xml$/m);
});

test('sitemap lists both language versions with hreflang alternates', () => {
  const xml = read('sitemap.xml');
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.ok(xml.includes('<loc>https://morgado.tech/</loc>'));
  assert.ok(xml.includes('<loc>https://morgado.tech/?lang=en</loc>'));
  for (const lang of ['de', 'en', 'x-default']) assert.ok(xml.includes(`hreflang="${lang}"`), lang);
});

test('index.html declares canonical and hreflang links', () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/morgado\.tech\/">/);
  assert.match(html, /hreflang="de" href="https:\/\/morgado\.tech\/"/);
  assert.match(html, /hreflang="en" href="https:\/\/morgado\.tech\/\?lang=en"/);
  assert.match(html, /hreflang="x-default" href="https:\/\/morgado\.tech\/"/);
});

test('index.html carries valid Person structured data', () => {
  const m = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m, 'JSON-LD block present');
  const data = JSON.parse(m[1]);
  assert.equal(data['@type'], 'ProfilePage');
  const person = data.mainEntity;
  assert.equal(person['@type'], 'Person');
  assert.equal(person.name, 'Mateus Morgado');
  assert.ok(person.sameAs.includes('https://github.com/mateusmorgado'));
  const img = person.image.replace('https://morgado.tech/', '');
  assert.ok(fs.existsSync(path.join(ROOT, img)), `image ${img} exists`);
});

test('every local asset, stylesheet and script referenced by the pages exists', () => {
  const missing = [];
  for (const page of ['index.html', 'impressum.html', '404.html']) {
    const src = read(page);
    for (const [, ref] of src.matchAll(/(?:src|href|poster)="((?:\/)?(?:assets|css|js)\/[^"#?]+)"/g)) {
      const file = decodeURIComponent(ref.replace(/^\//, ''));
      if (!fs.existsSync(path.join(ROOT, file))) missing.push(`${page}: ${ref}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('noindex pages stay out of the sitemap', () => {
  const xml = read('sitemap.xml');
  assert.ok(!xml.includes('impressum'));
  assert.ok(!xml.includes('404'));
});
