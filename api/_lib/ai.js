// Camada de IA com troca fácil de provedor.
// Para trocar, defina AI_PROVIDER=gemini (padrão) ou AI_PROVIDER=groq.
// Para adicionar outro, crie uma função com a mesma assinatura e registre em PROVIDERS.

import { HttpError } from './http.js';

const GEMINI_FALLBACK_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];

// Limite por chamada: a função da Vercel tem 60 s, então paramos antes e devolvemos um erro claro.
const CALL_TIMEOUT_MS = 50_000;

/** Desliga o "raciocínio" (thinking) nos modelos 2.5 Flash: fica bem mais rápido e cabe no tempo da Vercel. */
function thinkingConfig(model) {
  return /2\.5-flash/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {};
}

async function gemini({ system, prompt, temperature }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new HttpError(500, 'GEMINI_API_KEY não configurada no servidor.');
  const models = [process.env.GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS].filter(
    (m, i, all) => m && all.indexOf(m) === i,
  );
  const deadline = Date.now() + CALL_TIMEOUT_MS;
  let lastError;
  for (const model of models) {
    const remaining = deadline - Date.now();
    if (remaining < 3000) break;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
    let res;
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature, responseMimeType: 'application/json', ...thinkingConfig(model) },
        }),
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timer);
      if (err.name === 'AbortError') throw new HttpError(504, 'O Gemini demorou demais para responder. Tente de novo.');
      throw new HttpError(502, 'Não consegui falar com o Gemini.');
    }
    const data = await res.json().catch(() => ({}));
    clearTimeout(timer);
    if (res.status === 404) {
      lastError = new HttpError(502, `Modelo do Gemini não encontrado: ${model}`);
      continue; // tenta o próximo modelo da lista
    }
    if (res.status === 503 || res.status === 500) {
      // Modelo sobrecarregado (comum no plano gratuito): tenta o próximo da lista.
      lastError = new HttpError(503, 'O Gemini está sobrecarregado agora. Tente de novo em instantes.');
      continue;
    }
    if (!res.ok) {
      const msg = data?.error?.message || res.statusText;
      if (res.status === 429) {
        throw new HttpError(429, 'Limite gratuito do Gemini atingido. Espere um minuto e tente de novo.');
      }
      throw new HttpError(502, `Erro do Gemini (${res.status}): ${msg}`);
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

/** Extrai um objeto JSON de uma resposta de modelo (tolera ```json ... ```). */
export function parseJsonLoose(text) {
  const cleaned = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error('Resposta da IA não é JSON.');
  }
}

/** Pede à IA uma resposta em JSON. Tenta de novo uma vez se o JSON vier quebrado. */
export async function askJson({ system, prompt, temperature = 0.7 }) {
  const name = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const provider = PROVIDERS[name];
  if (!provider) throw new HttpError(500, `AI_PROVIDER desconhecido: ${name}`);
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await provider({ system, prompt, temperature });
    try {
      return parseJsonLoose(text);
    } catch {
      if (attempt === 1) throw new HttpError(502, 'A IA respondeu em um formato inválido. Tente de novo.');
    }
  }
}
