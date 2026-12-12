// Cliente do Wandbox (https://wandbox.org): compilador online gratuito, sem conta e sem chave.
// Cada caso de teste vira uma requisição; rodamos algumas em paralelo, sem exagerar.

import { HttpError } from './http.js';

const PARALLEL = 4;

function config() {
  return {
    url: (process.env.WANDBOX_URL || 'https://wandbox.org').replace(/\/$/, ''),
    compiler: process.env.WANDBOX_COMPILER || 'gcc-head',
    flags: process.env.WANDBOX_FLAGS || '-std=c++17\n-O2',
  };
}

async function runOne({ code, stdin }, cfg) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25_000);
  let res;
  try {
    res = await fetch(`${cfg.url}/api/compile.json`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ compiler: cfg.compiler, code, stdin: stdin ?? '', 'compiler-option-raw': cfg.flags }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new HttpError(504, 'O Wandbox demorou demais para responder. Tente de novo.');
    throw new HttpError(502, 'Não consegui falar com o Wandbox.');
  } finally {
    clearTimeout(timer);
  }
  if (res.status === 429) throw new HttpError(429, 'O Wandbox pediu para ir mais devagar. Espere um pouco e tente de novo.');
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new HttpError(502, `Erro do Wandbox (${res.status}).`);
  return toResult(data);
}

/** Converte a resposta do Wandbox no formato comum do app. */
export function toResult(data) {
  const exit = String(data.status ?? '');
  const compileOutput = String(data.compiler_error || '');
  const stdout = String(data.program_output || '');
  const stderr = String(data.program_error || '');
  const failed = exit !== '0' || Boolean(data.signal);
  if (failed && /\berror\b/i.test(compileOutput) && !stdout && !stderr) {
    return { kind: 'compile_error', stdout: '', stderr: '', compileOutput, status: 'Erro de compilação' };
  }
  if (failed) {
    const killed = /kill|xcpu/i.test(String(data.signal || ''));
    return {
      kind: killed ? 'timeout' : 'runtime_error',
      stdout,
      stderr: [stderr, data.signal ? `sinal: ${data.signal}` : '', exit && exit !== '0' ? `código de saída: ${exit}` : '']
        .filter(Boolean)
        .join('\n'),
      compileOutput,
      status: killed ? 'Tempo/memória excedidos' : 'Erro de execução',
    };
  }
  return { kind: 'ok', stdout, stderr, compileOutput, status: 'Executou' };
}

export async function runJobs(jobs) {
  const cfg = config();
  const results = new Array(jobs.length);
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await runOne(jobs[i], cfg);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, jobs.length) }, worker));
  return results;
}
