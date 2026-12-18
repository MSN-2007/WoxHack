// Dev-server middleware: keeps the OpenRouter key server-side (never in the browser bundle) and fails over across FREE models.
// POST /api/npc {messages}  -> {text, model, tried[]}      GET /api/status -> {models, keyPresent}
import { loadEnv } from 'vite';

const PREFER = ['gemma-4-31b', 'glm-5', 'gemma-4-26b', 'nemotron-3-ultra', 'lightning', 'flint', 'gemma', 'glm', 'nemotron', 'llama', 'qwen', 'mistral', 'gpt-oss'];
const AVOID = /r1|think|reason|vision|vl\b|omni|embed|audio|image|coder|guard|safety|lyria|toolcall|moderation|lfm|^~/i;
let cache = { at: 0, models: [] };

async function freeModels(key, forced) {
  if (forced.length) return forced;
  if (cache.models.length && Date.now() - cache.at < 10 * 60_000) return cache.models;
  try {
    const r = await fetch('https://openrouter.ai/api/v1/models', { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
    const j = await r.json();
    const free = (j.data || []).filter((m) => m.id !== 'openrouter/free' && (m.id.endsWith(':free') || (Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0)))
      .filter((m) => !AVOID.test(m.id) && (m.context_length ?? 8000) >= 4000);
    const rank = (id) => { const i = PREFER.findIndex((p) => id.includes(p)); return i < 0 ? 99 : i; };
    free.sort((a, b) => rank(a.id) - rank(b.id) || (b.context_length ?? 0) - (a.context_length ?? 0));
    // diversify providers so a fallback is a genuinely different model family
    const seen = new Set(); const out = [];
    for (const m of free) { const fam = m.id.split('/')[0]; if (!seen.has(fam)) { seen.add(fam); out.push(m.id); } }
    for (const m of free) if (!out.includes(m.id)) out.push(m.id);
    cache = { at: Date.now(), models: [...out.slice(0, 6), 'openrouter/free'] };
  } catch { cache = { at: Date.now(), models: ['google/gemma-4-31b-it:free', 'z-ai/glm-5.3:free', 'google/gemma-4-26b-a4b-it:free', 'openrouter/free'] }; }
  return cache.models;
}

async function callModel(key, model, messages, signal, opts = { json: true }) {
  const r = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'http://localhost:8080', 'X-Title': 'WoxHack Beyond Scripted NPCs' },
    body: JSON.stringify({ model, messages, temperature: 0.6, max_tokens: 700, reasoning: { effort: 'low', exclude: true } }),
  });
  if (!r.ok) throw new Error(`${model} → HTTP ${r.status}`);
  const j = await r.json();
  const text = j.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error(`${model} → empty`);
  if (j.choices?.[0]?.finish_reason === 'length') throw new Error(`${model} → truncated`);
  if (opts.json) { const a = text.indexOf('{'), z = text.lastIndexOf('}'); let ok = false; if (a >= 0 && z > a) { try { JSON.parse(text.slice(a, z + 1)); ok = true; } catch { /* invalid */ } } if (!ok) throw new Error(`${model} → not valid JSON`); }
  return { text, model: j.model || model };
}

/** Hedged failover: start model[0]; if it errors or is slow (>3s) start the next different model; first success wins, rest are aborted. */
function hedged(key, models, messages) {
  return new Promise((resolve, reject) => {
    const ctl = new AbortController(); const tried = []; let started = 0, failed = 0, done = false, timer = null;
    const launch = () => {
      if (done || started >= models.length) return; const m = models[started++]; clearTimeout(timer);
      callModel(key, m, messages, ctl.signal).then((out) => { if (done) return; done = true; clearTimeout(timer); ctl.abort(); resolve({ ...out, tried }); })
        .catch((e) => { if (done) return; tried.push(String(e.message || e)); console.warn('[npc]', e.message || e); failed++; if (failed >= models.length) { done = true; reject(Object.assign(new Error('all models failed'), { tried })); } else launch(); });
      timer = setTimeout(launch, 2500);
    };
    launch();
  });
}

export function openrouterPlugin() {
  return {
    name: 'openrouter-proxy',
    configureServer(server) { mount(server); },
    configurePreviewServer(server) { mount(server); },
  };
}

function mount(server) {
  {
    {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      const key = env.OPENROUTER_API_KEY;
      const forced = (env.OPENROUTER_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean);
      server.middlewares.use('/api/status', async (_req, res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ keyPresent: !!key, models: key ? await freeModels(key, forced) : [] }));
      });
      server.middlewares.use('/api/npc', async (req, res) => {
        res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') { res.statusCode = 405; return res.end('{}'); }
        if (!key) { res.statusCode = 503; return res.end(JSON.stringify({ error: 'no OPENROUTER_API_KEY in .env' })); }
        let body = ''; for await (const c of req) body += c;
        try {
          const { messages } = JSON.parse(body);
          const models = (await freeModels(key, forced)).slice(0, 5); // primary + different-model fallbacks
          try { return res.end(JSON.stringify(await hedged(key, models, messages))); }
          catch (e) {
            if ((e.tried || []).length && e.tried.every((t) => /429|529|503/.test(t))) {          // everything rate-limited at this instant: one brief retry
              await new Promise((r) => setTimeout(r, 1500));
              try { return res.end(JSON.stringify(await hedged(key, models, messages))); } catch (e2) { e = e2; }
            }
            return res.end(JSON.stringify({ error: 'all models failed', tried: e.tried || [] }));   // 200 + error body: the game falls back to its offline brain quietly
          }
        } catch (e) { res.statusCode = 400; res.end(JSON.stringify({ error: String(e) })); }
      });
    }
  }
}
