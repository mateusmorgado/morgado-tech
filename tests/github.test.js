// api/github.js: parsing the public contribution calendar and the cache/fallback behaviour.
const test = require('node:test');
const assert = require('node:assert/strict');
const { mockReq, mockRes } = require('./helpers');

delete process.env.GITHUB_TOKEN;

// A contribution page in the shape github.com serves: <td data-date> cells plus <tool-tip> counts.
function fakeCalendar(days = 371) {
  const start = Date.UTC(2025, 11, 1);
  let cells = '', tips = '';
  for (let i = 0; i < days; i++) {
    const date = new Date(start + i * 864e5).toISOString().slice(0, 10);
    const n = i % 7 === 0 ? 3 : 0;
    cells += `<td tabindex="0" data-ix="${i}" data-date="${date}" id="contribution-day-component-${i}" data-level="${n ? 2 : 0}" class="ContributionCalendar-day"></td>`;
    tips += `<tool-tip id="tt-${i}" for="contribution-day-component-${i}" popover="manual">${n ? `${n} contributions` : 'No contributions'} on ${date}.</tool-tip>`;
  }
  return `<h2>1,234 contributions in the last year</h2><table>${cells}</table>${tips}`;
}

function freshHandler() {
  delete require.cache[require.resolve('../api/github')];
  return require('../api/github');
}

test('parses days, counts, levels and the yearly total', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(fakeCalendar(), { status: 200 }));
  const res = mockRes();
  await freshHandler()(mockReq(), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.user, 'mateusmorgado');
  assert.equal(res.body.total, 1234);
  assert.equal(res.body.days.length, 371);
  assert.deepEqual(res.body.days[0], ['2025-12-01', 3, 2]);
  assert.deepEqual(res.body.days[1], ['2025-12-02', 0, 0]);
  assert.equal(res.body.from, '2025-12-01');
  assert.match(res.headers['cache-control'], /s-maxage=3600/);
});

test('caches for an hour: a second request does not hit GitHub', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(fakeCalendar(), { status: 200 }));
  const handler = freshHandler();
  await handler(mockReq(), mockRes());
  await handler(mockReq(), mockRes());
  assert.equal(fetchMock.mock.callCount(), 1);
});

test('returns 502 when GitHub fails and nothing is cached', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('nope', { status: 503 }));
  const res = mockRes();
  await freshHandler()(mockReq(), res);
  assert.equal(res.statusCode, 502);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('rejects a page that does not look like a calendar', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(fakeCalendar(20), { status: 200 }));
  const res = mockRes();
  await freshHandler()(mockReq(), res);
  assert.equal(res.statusCode, 502);
});
