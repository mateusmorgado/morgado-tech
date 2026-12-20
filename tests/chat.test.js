// api/chat.js: input validation and the 0-token predefined answers (no Gemini key needed).
const test = require('node:test');
const assert = require('node:assert/strict');
const { mockReq, mockRes } = require('./helpers');
const PREDEFINED = require('../lib/predefined.json');

delete process.env.GEMINI_API_KEY;
const chat = require('../api/chat');

let ipCounter = 0;
const call = async (opts) => {
  const res = mockRes();
  await chat(mockReq({ ip: `198.51.100.${++ipCounter}`, ...opts }), res);
  return res;
};

test('rejects anything but POST', async () => {
  const res = await call({ method: 'GET' });
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers['cache-control'], 'no-store');
});

test('rejects a conversation that does not end with a user message', async () => {
  const res = await call({ method: 'POST', body: { messages: [{ role: 'assistant', content: 'Hi' }] } });
  assert.equal(res.statusCode, 400);
});

test('answers every predefined question from JSON without calling Gemini', async () => {
  for (const entry of PREDEFINED) {
    for (const question of entry.match) {
      const res = await call({ method: 'POST', body: { lang: entry.replyLang, messages: [{ role: 'user', content: question }] } });
      assert.equal(res.statusCode, 200, question);
      assert.equal(res.body.cached, true, question);
      assert.equal(res.body.reply, entry.reply);
      assert.equal(res.body.usage.total, 0);
      assert.ok(res.body.a2ui.length === 3, question);
    }
  }
});

test('matching ignores case and punctuation', async () => {
  const q = PREDEFINED[0].match[0];
  const res = await call({ method: 'POST', body: { messages: [{ role: 'user', content: `  ${q.toUpperCase().replace(/\?$/, '')} !! ` }] } });
  assert.equal(res.body.cached, true);
});

test('free questions report not_configured when no Gemini key is set', async () => {
  const res = await call({ method: 'POST', body: { messages: [{ role: 'user', content: 'What is your favourite rock?' }] } });
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.error, 'not_configured');
});

test('rate-limits a single IP after 10 requests a minute', async () => {
  const codes = [];
  for (let i = 0; i < 11; i++) {
    const res = mockRes();
    await chat(mockReq({ method: 'POST', body: {}, ip: '192.0.2.99' }), res);
    codes.push(res.statusCode);
  }
  assert.deepEqual(codes.slice(0, 10), Array(10).fill(400));
  assert.equal(codes[10], 429);
});
