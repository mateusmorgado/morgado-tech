// POST /api/chat  { messages:[{role:'user'|'assistant', content:string}], lang:'de'|'en' }
//                 or { mode:'a2ui_companion', userText?:string, assistantText:string, lang:'de'|'en' }
// Env: GEMINI_API_KEY (required for live questions), GEMINI_MODEL (optional)
const { buildPrompt } = require('../lib/knowledge');
const { RESPONSE_SCHEMA, COMPANION_SCHEMA, buildA2UIMessages } = require('../lib/a2ui');
const PREDEFINED = require('../lib/predefined.json');

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
const MAX_MESSAGES = 12;      // history sent to the model
const MAX_CHARS = 600;        // per user message

function normalizeQuery(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[?!.,;:–—\-/'"„“‚’()&]/g, ' ')
    .replace(/\b(und|and)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PREDEFINED_MAP = new Map();
for (const entry of PREDEFINED) {
  for (const phrase of entry.match || []) {
    PREDEFINED_MAP.set(normalizeQuery(phrase), entry);
  }
}

const hits = new Map();       // very small per-instance rate limit
function limited(ip) {
  const now = Date.now(), win = 60_000, max = 12;
  const arr = (hits.get(ip) || []).filter(t => now - t < win);
  arr.push(now); hits.set(ip, arr);
  if (hits.size > 500) hits.clear();
  return arr.length > max;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });

  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
  if (limited(ip)) return res.status(429).json({ error: 'rate_limited' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const lang = body.lang === 'en' ? 'en' : 'de';

  if (body.mode === 'a2ui_companion') {
    if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'not_configured' });
    const userText = typeof body.userText === 'string' ? body.userText.trim().slice(0, 400) : '';
    const assistantText = typeof body.assistantText === 'string' ? body.assistantText.trim().slice(0, 800) : '';
    if (!assistantText && !userText) return res.status(400).json({ error: 'bad_request' });
    try {
      const turnText = [
        userText ? `Visitor: ${userText}` : '',
        assistantText ? `Live Avatar: ${assistantText}` : '',
      ].filter(Boolean).join('\n');
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: (await buildPrompt({ a2ui: true }))
                + `\n\nSITE LANGUAGE: ${lang === 'de' ? 'German' : 'English'}`
                + `\nAVATAR COMPANION MODE: The visitor is talking live with Mateus's video avatar. Choose the single most helpful A2UI card to display beside the avatar to visually support what was just discussed (strictly grounded in KNOWLEDGE). Use kind="none" for pure greetings, farewells, or casual small talk with no portfolio topic. Always set replyLang to match the spoken language.`
            }]
          },
          contents: [{ role: 'user', parts: [{ text: turnText }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 1200,
            responseMimeType: 'application/json',
            responseSchema: COMPANION_SCHEMA,
          }
        })
      });
      if (!r.ok) {
        const t = (await r.text()).slice(0, 400); console.error('gemini companion', r.status, t);
        return res.status(502).json({ error: 'upstream', status: r.status });
      }
      const data = await r.json();
      const parts = data.candidates?.[0]?.content?.parts || [];
      const textParts = parts.filter(p => !p.thought && typeof p.text === 'string');
      const raw = (textParts.length ? textParts : parts).map(p => p.text || '').join('').trim();
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
      let a2ui = [];
      let kind = 'none';
      try {
        const parsed = JSON.parse(cleaned);
        if (parsed && parsed.kind && parsed.kind !== 'none') {
          kind = parsed.kind;
          const uiLang = parsed.replyLang === 'en' || parsed.replyLang === 'de' ? parsed.replyLang : lang;
          const surfaceId = `av-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
          a2ui = buildA2UIMessages(parsed, uiLang, surfaceId, { inAvatar: true });
        }
      } catch (_) {}
      const u = data.usageMetadata || {};
      const usage = { prompt: u.promptTokenCount || 0, output: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), total: u.totalTokenCount || 0 };
      return res.status(200).json({ a2ui, kind, usage });
    } catch (e) {
      console.error(e);
      if (e.message.startsWith('knowledge_')) return res.status(503).json({ error: 'knowledge_unavailable' });
      return res.status(500).json({ error: 'server' });
    }
  }

  const msgs = (Array.isArray(body.messages) ? body.messages : [])
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-MAX_MESSAGES)
    .map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content.slice(0, MAX_CHARS) }] }));
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return res.status(400).json({ error: 'bad_request' });

  // Serve predefined main questions directly from static JSON (0 Gemini tokens, instant A2UI response)
  const lastText = msgs[msgs.length - 1].parts[0].text;
  const preset = PREDEFINED_MAP.get(normalizeQuery(lastText));
  if (preset) {
    const uiLang = preset.replyLang === 'en' || preset.replyLang === 'de' ? preset.replyLang : lang;
    const surfaceId = `s-${preset.id}-${Date.now().toString(36).slice(-4)}`;
    const a2ui = buildA2UIMessages(preset, uiLang, surfaceId, { inAvatar: Boolean(body.inAvatar) });
    return res.status(200).json({
      reply: preset.reply,
      a2ui,
      usage: { prompt: 0, output: 0, total: 0 },
      cached: true,
    });
  }

  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: 'not_configured' });

  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: (await buildPrompt({ a2ui: true })) + `\n\nSITE LANGUAGE: ${lang === 'de' ? 'German' : 'English'}` }] },
        contents: msgs,
        generationConfig: {
          temperature: 0.45,
          maxOutputTokens: 1600,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        }
      })
    });
    if (!r.ok) {
      const t = (await r.text()).slice(0, 400); console.error('gemini', r.status, t);
      let msg = ''; try { msg = JSON.parse(t).error?.message || ''; } catch (_) {}
      return res.status(502).json({ error: 'upstream', status: r.status, detail: msg.slice(0, 200) });
    }
    const data = await r.json();
    const parts = data.candidates?.[0]?.content?.parts || [];
    const textParts = parts.filter(p => !p.thought && typeof p.text === 'string');
    const raw = (textParts.length ? textParts : parts).map(p => p.text || '').join('').trim();
    if (!raw) return res.status(502).json({ error: 'empty' });

    let reply = '';
    let a2ui = [];
    const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    try {
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed.reply === 'string' && parsed.reply.trim()) {
        reply = parsed.reply.trim();
        const uiLang = parsed.replyLang === 'en' || parsed.replyLang === 'de' ? parsed.replyLang : lang;
        const surfaceId = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        a2ui = buildA2UIMessages(parsed, uiLang, surfaceId);
      }
    } catch (_) {
      // Truncated/malformed JSON recovery: extract the already-complete "reply" string so raw JSON never leaks to the chat UI
      const m = cleaned.match(/"reply"\s*:\s*"((?:[^"\\]|\\.)*)"/);
      if (m) {
        try { reply = JSON.parse(`"${m[1]}"`).trim(); } catch (_) {}
      }
      if (!reply && !cleaned.startsWith('{')) reply = cleaned;
    }
    if (!reply) return res.status(502).json({ error: 'malformed' });

    const u = data.usageMetadata || {};
    const usage = { prompt: u.promptTokenCount || 0, output: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0), total: u.totalTokenCount || 0 };
    return res.status(200).json({ reply, a2ui, usage });
  } catch (e) {
    console.error(e);
    if (e.message.startsWith('knowledge_')) {
      return res.status(503).json({ error: 'knowledge_unavailable' });
    }
    return res.status(500).json({ error: 'server' });
  }
};
