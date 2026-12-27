// Camada de IA com troca fácil de provedor.
// Para trocar, defina AI_PROVIDER=gemini (padrão) ou AI_PROVIDER=groq.
// Para adicionar outro, crie uma função com a mesma assinatura e registre em PROVIDERS.

import { HttpError } from './http.js';

// Do mais rápido para o mais lento; todos têm plano gratuito.
// Datas de desligamento: https://ai.google.dev/gemini-api/docs/deprecations
const GEMINI_FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-2.5-flash'];

// A função da Vercel tem 60 s. Todas as tentativas de um pedido dividem este prazo,
// para sempre devolvermos um erro claro antes de a Vercel derrubar a função.
const TOTAL_TIMEOUT_MS = 50_000;
// Limite por modelo: se um travar, ainda sobra tempo para o próximo responder.
const MODEL_TIMEOUT_MS = 25_000;
const MIN_ATTEMPT_MS = 3000;

/** Reduz o "raciocínio" (thinking) ao mínimo que cada modelo aceita, para caber no tempo da Vercel. */
function thinkingConfig(model) {
  if (/2\.5-flash/.test(model)) return { thinkingConfig: { thinkingBudget: 0 } };
  if (/^gemini-[12]\./.test(model)) return {};
  // O 3.8 Flash recusa "minimal"; "low" é aceito por todos a partir do Gemini 3.
  const minimal = /flash-lite|gemini-3\.[56]-flash/.test(model);
  return { thinkingConfig: { thinkingLevel: minimal ? 'minimal' : 'low' } };
}

/** A partir do Gemini 3 a temperatura é ignorada (e será recusada em modelos futuros). */
function temperatureConfig(model, temperature) {
  return /^gemini-[12]\./.test(model) ? { temperature } : {};
}

const isTimeout = (err) => err.name === 'TimeoutError' || err.name === 'AbortError';

async function gemini({ system, prompt, temperature, deadline }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new HttpError(500, 'GEMINI_API_KEY não configurada no servidor.');
  const models = [process.env.GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS].filter(
    (m, i, all) => m && all.indexOf(m) === i,
  );
  let lastError;
  for (const model of models) {
    const remaining = deadline - Date.now();
    if (remaining < MIN_ATTEMPT_MS) break;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const started = Date.now();
    let res;
    let data;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            ...temperatureConfig(model, temperature),
            ...thinkingConfig(model),
          },
        }),
        signal: AbortSignal.timeout(Math.min(remaining, MODEL_TIMEOUT_MS)),
      });
      data = await res.json().catch((err) => {
        if (isTimeout(err)) throw err;
        return {};
      });
    } catch (err) {
      if (!isTimeout(err)) throw new HttpError(502, 'Não consegui falar com o Gemini.');
      console.warn(`Gemini ${model}: sem resposta em ${Date.now() - started} ms`);
      lastError = new HttpError(504, 'O Gemini demorou demais para responder. Tente de novo.');
      continue;
    }
    if (!res.ok) {
      console.warn(`Gemini ${model}: HTTP ${res.status} em ${Date.now() - started} ms`);
      if (res.status === 404) {
        // Modelo desligado ou indisponível para esta chave; não esconde um erro mais útil de antes.
        lastError ||= new HttpError(502, `Modelo do Gemini não encontrado: ${model}`);
        continue;
      }
      if (res.status === 503 || res.status === 500) {
        // Modelo sobrecarregado (comum no plano gratuito).
        lastError = new HttpError(503, 'O Gemini está sobrecarregado agora. Tente de novo em instantes.');
        continue;
      }
      if (res.status === 429) {
        // O limite gratuito é contado por modelo, então o próximo ainda pode responder.
        lastError = new HttpError(429, 'Limite gratuito do Gemini atingido. Espere um minuto e tente de novo.');
        continue;
      }
      throw new HttpError(502, `Erro do Gemini (${res.status}): ${data?.error?.message || res.statusText}`);
    }
    const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    if (!text) throw new HttpError(502, 'O Gemini não retornou conteúdo (talvez bloqueado por filtro).');
    return text;
  }
  throw lastError || new HttpError(504, 'O Gemini demorou demais para responder. Tente de novo.');
}

async function groq({ system, prompt, temperature }) {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new HttpError(500, 'GROQ_API_KEY não configurada no servidor.');
  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 429) throw new HttpError(429, 'Limite gratuito do Groq atingido. Tente de novo em instantes.');
    throw new HttpError(502, `Erro do Groq (${res.status}): ${data?.error?.message || res.statusText}`);
  }
  return data.choices?.[0]?.message?.content || '';
}

const PROVIDERS = { gemini, groq };

/** Dobra barras invertidas que não formam um escape JSON válido (ex.: "\le" de uma fórmula em LaTeX). */
function fixEscapes(text) {
  return text.replace(/\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4})?/g, (m) => (m.length > 1 ? m : '\\\\'));
}

function parseOrRepair(text) {
  try {
    return JSON.parse(text);
  } catch {
    return JSON.parse(fixEscapes(text));
  }
}

/** Extrai um objeto JSON de uma resposta de modelo (tolera ```json ... ```). */
export function parseJsonLoose(text) {
  const cleaned = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return parseOrRepair(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return parseOrRepair(cleaned.slice(start, end + 1));
    throw new Error('Resposta da IA não é JSON.');
  }
}

/**
 * Pede à IA uma resposta em JSON. Tenta de novo uma vez se o JSON vier quebrado
 * ou se `isValid` (opcional) recusar o conteúdo.
 */
export async function askJson({ system, prompt, temperature = 0.7, isValid = () => true }) {
  const name = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const provider = PROVIDERS[name];
  if (!provider) throw new HttpError(500, `AI_PROVIDER desconhecido: ${name}`);
  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await provider({ system, prompt, temperature, deadline });
    try {
      const data = parseJsonLoose(text);
      if (isValid(data)) return data;
    } catch {
      // JSON quebrado: tenta de novo abaixo.
    }
    console.warn(`IA: resposta em formato inválido (tentativa ${attempt + 1})`);
  }
  throw new HttpError(502, 'A IA respondeu em um formato inválido. Tente de novo.');
}
