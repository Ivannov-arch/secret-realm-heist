// Server-side LLM endpoint for Shadow Thief Rival AI (Vercel Node.js Function + local server.mjs)
// Reads API keys strictly from process.env — never exposed to browser clients.

const VALID_STRATEGIES = new Set([
  'rush_relic',
  'flank_relic',
  'intercept_player',
  'escape_exit',
  'ambush',
]);
const VALID_ABILITIES = new Set(['none', 'stealth', 'strike', 'thunder']);

const SYSTEM_PROMPT = [
  'You are the Shadow Thief, a cunning Wuxia rival cultivator racing the Jade Swordsman for a sacred relic.',
  'Analyze the compact game state and reply with ONLY a JSON object with keys:',
  '- "strategy": one of "rush_relic", "flank_relic", "intercept_player", "escape_exit", "ambush"',
  '- "preferAbility": one of "none", "stealth", "strike", "thunder" (only pick "thunder" if rivalHasRelic is true)',
  '- "taunt": a sharp Wuxia rival line (max 8 words, no quotes around it)',
  'Rules: If rivalHasRelic is true, prefer "escape_exit" (or "thunder" if guards/player are close). If playerHasRelic is true, prefer "intercept_player". If guards are chasing rival, prefer "stealth" or "flank_relic".',
].join('\n');

function sanitizePlan(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    obj = JSON.parse(match[0]);
  }
  if (!obj || typeof obj !== 'object') return null;

  const strategy = VALID_STRATEGIES.has(obj.strategy) ? obj.strategy : 'rush_relic';
  const preferAbility = VALID_ABILITIES.has(obj.preferAbility) ? obj.preferAbility : 'none';
  const taunt = String(obj.taunt ?? '')
    .replace(/["\r\n]/g, '')
    .trim()
    .slice(0, 56);

  return {
    strategy,
    preferAbility,
    taunt: taunt || 'The relic belongs to the shadows.',
  };
}

async function callGemini(prompt, env) {
  const key = env.GEMINI_API_KEY?.trim();
  if (!key) throw new Error('GEMINI_API_KEY missing');
  const requested = env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  const candidates = requested === 'gemini-3.5-flash-lite' ? [requested] : [requested, 'gemini-3.5-flash-lite'];
  let lastStatus = 0;

  for (const model of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 256,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (res.status === 404 && model !== 'gemini-3.5-flash-lite') {
      lastStatus = 404;
      continue;
    }
    if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty Gemini response');
    return { provider: 'gemini', model, plan: sanitizePlan(text) };
  }
  throw new Error(`Gemini HTTP ${lastStatus || 404}`);
}

async function callOpenAICompat(provider, baseUrl, key, model, prompt, extraHeaders = {}) {
  if (!key) throw new Error(`${provider} API key missing`);
  const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      temperature: 0.7,
      max_tokens: 120,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`${provider} HTTP ${res.status}`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error(`Empty ${provider} response`);
  return { provider, model, plan: sanitizePlan(text) };
}

async function callOllama(prompt, env) {
  const baseUrl = (env.OLLAMA_BASE_URL?.trim() || 'http://localhost:11434').replace(/\/$/, '');
  const model = env.OLLAMA_MODEL?.trim() || 'llama3.2';
  const res = await fetch(`${baseUrl}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      stream: false,
      format: 'json',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  const data = await res.json();
  return { provider: 'ollama', model, plan: sanitizePlan(data?.message?.content) };
}

async function runProvider(name, prompt, env) {
  switch (name) {
    case 'gemini':
      return callGemini(prompt, env);
    case 'groq':
      return callOpenAICompat(
        'groq',
        env.GROQ_BASE_URL || 'https://api.groq.com/openai/v1',
        env.GROQ_API_KEY?.trim(),
        env.GROQ_MODEL || 'openai/gpt-oss-20b',
        prompt,
      );
    case 'mistral':
      return callOpenAICompat(
        'mistral',
        env.MISTRAL_BASE_URL || 'https://api.mistral.ai/v1',
        env.MISTRAL_API_KEY?.trim(),
        env.MISTRAL_MODEL || 'mistral-small-latest',
        prompt,
      );
    case 'cerebras':
      return callOpenAICompat(
        'cerebras',
        env.CEREBRAS_BASE_URL || 'https://api.cerebras.ai/v1',
        env.CEREBRAS_API_KEY?.trim(),
        env.CEREBRAS_MODEL || 'llama3.1-8b',
        prompt,
      );
    case 'openrouter':
      return callOpenAICompat(
        'openrouter',
        env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
        env.OPENROUTER_API_KEY?.trim(),
        env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
        prompt,
        {
          'HTTP-Referer': env.OPENROUTER_SITE_URL || 'http://localhost:8000',
          'X-Title': env.OPENROUTER_APP_NAME || 'Secret Realm Heist',
        },
      );
    case 'ollama':
      return callOllama(prompt, env);
    default:
      throw new Error(`Unsupported provider: ${name}`);
  }
}

export async function decideRivalPlan(state, env = process.env) {
  const primary = (env.LLM_PROVIDER || 'gemini').trim().toLowerCase();
  const order = [primary, ...['gemini', 'groq', 'mistral', 'cerebras', 'openrouter'].filter((p) => p !== primary)];
  const prompt = `Live heist state JSON:\n${JSON.stringify(state)}`;

  const errors = [];
  for (const provider of order) {
    // Skip providers without a configured key (except ollama)
    if (provider === 'gemini' && !env.GEMINI_API_KEY?.trim()) continue;
    if (provider === 'groq' && !env.GROQ_API_KEY?.trim()) continue;
    if (provider === 'mistral' && !env.MISTRAL_API_KEY?.trim()) continue;
    if (provider === 'cerebras' && !env.CEREBRAS_API_KEY?.trim()) continue;
    if (provider === 'openrouter' && !env.OPENROUTER_API_KEY?.trim()) continue;

    try {
      const result = await runProvider(provider, prompt, env);
      if (result.plan) return result;
    } catch (err) {
      errors.push(`${provider}: ${err.message}`);
      console.error(`[rival-ai] ${provider} failed:`, err.message);
    }
  }

  return {
    provider: 'fallback',
    model: 'local',
    plan: {
      strategy: state?.rivalHasRelic
        ? 'escape_exit'
        : state?.playerHasRelic
          ? 'intercept_player'
          : 'rush_relic',
      preferAbility: 'none',
      taunt: state?.rivalHasRelic ? 'Too slow, swordsman!' : 'The relic is mine first.',
    },
    errors,
  };
}

// Vercel Function named handler (Node.js runtime, Web Request/Response API)
export async function POST(request) {
  try {
    const state = await request.json();
    const result = await decideRivalPlan(state, process.env);
    return Response.json(result, {
      status: 200,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('[rival-ai] request error:', err);
    return Response.json({ error: 'Invalid request payload' }, { status: 400 });
  }
}
