// Cliente do Judge0: compila e executa código C++ contra casos de teste.
// Usa submissões em lote para gastar poucas requisições da cota gratuita.

import { HttpError } from './http.js';

const b64 = (s) => Buffer.from(s ?? '', 'utf8').toString('base64');
const unb64 = (s) => (s ? Buffer.from(s, 'base64').toString('utf8') : '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function judge0Configured() {
  const url = process.env.JUDGE0_URL || '';
  // RapidAPI exige chave; uma instância própria pode funcionar só com a URL.
  return Boolean(
    process.env.JUDGE0_RAPIDAPI_KEY || process.env.JUDGE0_AUTH_TOKEN || (url && !url.includes('rapidapi.com')),
  );
}

function config() {
  const base = (process.env.JUDGE0_URL || 'https://judge0-ce.p.rapidapi.com').replace(/\/$/, '');
  const headers = { 'content-type': 'application/json' };
  if (process.env.JUDGE0_RAPIDAPI_KEY) {
    headers['x-rapidapi-key'] = process.env.JUDGE0_RAPIDAPI_KEY;
    headers['x-rapidapi-host'] = new URL(base).host;
  }
  if (process.env.JUDGE0_AUTH_TOKEN) headers['x-auth-token'] = process.env.JUDGE0_AUTH_TOKEN;
  return { base, headers, languageId: Number(process.env.JUDGE0_LANGUAGE_ID || 54) };
}

async function call(url, options) {
  const res = await fetch(url, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 429) throw new HttpError(429, 'Limite gratuito do Judge0 atingido. Tente mais tarde.');
    if (res.status === 401 || res.status === 403) throw new HttpError(502, 'Chave do Judge0 inválida ou sem assinatura do plano.');
    throw new HttpError(502, `Erro do Judge0 (${res.status}): ${data?.message || data?.error || res.statusText}`);
  }
  return data;
}

/**
 * Executa vários programas (código + stdin) e devolve stdout, status e erros de cada um.
 * @param {{code: string, stdin: string}[]} jobs
 */
export async function runBatch(jobs) {
  const { base, headers, languageId } = config();
  const results = [];
  // O Judge0 CE aceita até 20 submissões por lote.
  for (let i = 0; i < jobs.length; i += 20) {
    const chunk = jobs.slice(i, i + 20);
    const created = await call(`${base}/submissions/batch?base64_encoded=true`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        submissions: chunk.map((j) => ({
          language_id: languageId,
          source_code: b64(j.code),
          stdin: b64(j.stdin),
          cpu_time_limit: 2,
          memory_limit: 128000,
        })),
      }),
    });
    const tokens = created.map((c) => c.token);
    if (tokens.some((t) => !t)) throw new HttpError(502, 'O Judge0 recusou a submissão.');

    const fields = 'token,stdout,stderr,compile_output,message,status,time,memory';
    let done = null;
    for (let poll = 0; poll < 12; poll++) {
      await sleep(poll === 0 ? 1500 : 2000);
      const data = await call(
        `${base}/submissions/batch?tokens=${tokens.join(',')}&base64_encoded=true&fields=${fields}`,
        { headers },
      );
      const subs = data.submissions || [];
      if (subs.length === tokens.length && subs.every((s) => s?.status?.id > 2)) {
        done = subs;
        break;
      }
    }
    if (!done) throw new HttpError(504, 'O Judge0 demorou demais para responder. Tente de novo.');
    for (const s of done) {
      results.push({
        statusId: s.status.id,
        status: s.status.description,
        stdout: unb64(s.stdout),
        stderr: unb64(s.stderr),
        compileOutput: unb64(s.compile_output),
        message: unb64(s.message),
        time: s.time,
        memory: s.memory,
      });
    }
  }
  return results;
}

/** Compara saídas ignorando espaços no fim das linhas e linhas vazias no final. */
export function normalizeOutput(s) {
  return String(s ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .replace(/\n+$/, '');
}

export function outputsMatch(actual, expected) {
  return normalizeOutput(actual) === normalizeOutput(expected);
}
