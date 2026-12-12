// Camada de IA com troca fácil de provedor.
// Para trocar, defina AI_PROVIDER=gemini (padrão) ou AI_PROVIDER=groq.
// Para adicionar outro, crie uma função com a mesma assinatura e registre em PROVIDERS.

import { HttpError } from './http.js';

const GEMINI_FALLBACK_MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];

async function gemini({ system, prompt, temperature }) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new HttpError(500, 'GEMINI_API_KEY não configurada no servidor.');
  const models = [process.env.GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS].filter(
    (m, i, all) => m && all.indexOf(m) === i,
  );
  let lastError;
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature, responseMimeType: 'application/json' },
      }),
    });
    if (res.status === 404) {
      lastError = new HttpError(502, `Modelo do Gemini não encontrado: ${model}`);
      continue; // tenta o próximo modelo da lista
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = data?.error?.message || res.statusText;
      if (res.status === 429) {
        throw new HttpError(429, 'Limite gratuito do Gemini atingido. Espere um pouco e tente de novo.');
      }
      throw new HttpError(502, `Erro do Gemini (${res.status}): ${msg}`);
    }
    const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
    if (!text) throw new HttpError(502, 'O Gemini não retornou conteúdo (talvez bloqueado por filtro).');
    return text;
  }
  throw lastError;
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
