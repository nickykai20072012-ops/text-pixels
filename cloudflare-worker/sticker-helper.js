// Sticker maker helper: a Cloudflare Worker that keeps your Anthropic API key secret.
// Settings (Worker > Settings > Variables and Secrets):
//   ANTHROPIC_API_KEY  (Secret)  your key from console.anthropic.com
//   FAMILY_PASSWORD    (Secret)  the password family members type once on their phone
//   ALLOWED_ORIGINS    (Text)    your site address, e.g. https://yourname.github.io
//   MODEL              (Text, optional)  defaults to claude-sonnet-5-5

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
    if (!env.FAMILY_PASSWORD || req.headers.get('X-Family-Password') !== env.FAMILY_PASSWORD) {
      return reply({ error: 'password' }, 401);
    }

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
