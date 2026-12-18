// Sticker maker helper: a Cloudflare Worker that keeps your Anthropic API key secret.
// Settings (Worker > Settings > Variables and Secrets):
//   ANTHROPIC_API_KEY  (Secret)  your key from console.anthropic.com
//   FAMILY_PASSWORD    (Secret)  the password family members type once on their phone
//                                 (or set FAMILY_PASSWORD_FALLBACK below instead)
//   ALLOWED_ORIGINS    (Text)    your site address, e.g. https://yourname.github.io
//   MODEL              (Text, optional)  defaults to claude-sonnet-5-5

// Optional: put the family password here instead of in Cloudflare's settings.
// Never commit a real password here if this file is in a public repo.
const FAMILY_PASSWORD_FALLBACK = '';

// Slows down password guessing: after 8 wrong tries, that connection is locked out for an hour.
const fails = new Map();
const LIMIT = 8, LOCK_MS = 60 * 60 * 1000;

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
    const originOk = allowed.length === 0 || allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': originOk ? origin || '*' : 'null',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Family-Password',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const reply = (obj, status = 200) =>
      new Response(JSON.stringify(obj), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'POST') return reply({ error: 'not_allowed' }, 405);
    if (!originOk) return reply({ error: 'origin' }, 403);
    const ip = req.headers.get('CF-Connecting-IP') || 'unknown';
    const f = fails.get(ip);
    if (f && f.n >= LIMIT && Date.now() - f.t < LOCK_MS) return reply({ error: 'locked' }, 429);
    const password = env.FAMILY_PASSWORD || FAMILY_PASSWORD_FALLBACK;
    if (!password || req.headers.get('X-Family-Password') !== password) {
      const n = f && Date.now() - f.t < LOCK_MS ? f.n + 1 : 1;
      fails.set(ip, { n, t: Date.now() });
      return reply({ error: 'password' }, 401);
    }
    fails.delete(ip);

    let body;
    try { body = await req.json(); } catch { return reply({ error: 'bad_request' }, 400); }
    const prompt = String(body.prompt || '');
    if (!prompt || prompt.length > 60000) return reply({ error: 'bad_request' }, 400);

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: env.MODEL || 'claude-sonnet-5-5',
        max_tokens: 8000,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!r.ok) {
      const detail = (await r.text()).slice(0, 300);
      return reply({ error: r.status === 429 || r.status === 529 ? 'busy' : 'upstream', detail }, 502);
    }
    const data = await r.json();
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    return reply({ text });
  },
};
