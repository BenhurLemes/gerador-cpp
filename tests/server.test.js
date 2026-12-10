// Testes das funções serverless com fetch simulado (sem chamar Gemini/Judge0 de verdade).
// Rode com: npm test

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonLoose } from '../api/_lib/ai.js';
import { normalizeOutput, outputsMatch } from '../api/_lib/judge0.js';
import { parseGithubUrl } from '../api/_lib/github.js';
import generateExercises from '../api/generate-exercises.js';
import runTests from '../api/run-tests.js';
import reviewExercise from '../api/review-exercise.js';

function fakeRes() {
  return {
    statusCode: 0,
    body: null,
    status(c) {
      this.statusCode = c;
      return this;
    },
    json(b) {
      this.body = b;
    },
  };
}
const call = async (fn, body, headers = {}) => {
  const res = fakeRes();
  await fn({ method: 'POST', body, headers }, res);
  return res;
};
const geminiReply = (obj) => ({
  ok: true,
  status: 200,
  json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] }),
});

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test';
  process.env.JUDGE0_RAPIDAPI_KEY = 'test';
  delete process.env.APP_PASSWORD;
  delete process.env.AI_PROVIDER;
});

test('parseJsonLoose aceita blocos ```json', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseJsonLoose('texto {"a":2} fim'), { a: 2 });
});

test('comparação de saída ignora espaços finais', () => {
  assert.equal(normalizeOutput('1 2 \r\n3\n\n'), '1 2\n3');
  assert.ok(outputsMatch('42\n', '42'));
  assert.ok(!outputsMatch('4 2', '42'));
});

test('parseGithubUrl', () => {
  assert.deepEqual(parseGithubUrl('https://github.com/a/b.git'), { owner: 'a', repo: 'b', ref: null, path: '' });
  assert.deepEqual(parseGithubUrl('https://github.com/a/b/tree/dev/src'), { owner: 'a', repo: 'b', ref: 'dev', path: 'src' });
  assert.throws(() => parseGithubUrl('https://gitlab.com/a/b'));
});

test('generate-exercises: escolhe temas e gera 10 exercícios', async () => {
  const prompts = [];
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    const prompt = body.contents[0].parts[0].text;
    prompts.push(prompt);
    if (prompt.startsWith('Escolha')) {
      return geminiReply({ themes: Array.from({ length: 10 }, (_, i) => ({ theme: `T${i}`, concept: 'laços' })) });
    }
    const n = (prompt.match(/^\d+\. /gm) || []).length;
    return geminiReply({
      exercises: Array.from({ length: n }, (_, i) => ({
        title: `E${i}`,
        statement: 'x',
        tests: [{ input: '1', expected: '1' }],
        reference: 'int main(){}',
        evil: '<script>',
      })),
    });
  };
  const res = await call(generateExercises, { difficulty: 'medio', avoidThemes: ['Fibonacci — coelhos'] });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(res.body.exercises.length, 10);
  assert.equal(res.body.exercises[9].id, 'ex10');
  assert.equal(res.body.exercises[0].evil, undefined);
  assert.match(prompts[0], /Fibonacci — coelhos/);
});

test('generate-exercises: dificuldade inválida → 400', async () => {
  const res = await call(generateExercises, { difficulty: 'x' });
  assert.equal(res.statusCode, 400);
});

test('APP_PASSWORD protege as rotas', async () => {
  process.env.APP_PASSWORD = 'segredo';
  assert.equal((await call(generateExercises, { difficulty: 'facil' })).statusCode, 401);
});

test('run-tests: usa a saída da referência como esperado e compara', async () => {
  const sent = [];
  globalThis.fetch = async (url, opts = {}) => {
    if (opts.method === 'POST') {
      const subs = JSON.parse(opts.body).submissions;
      sent.push(...subs);
      return { ok: true, status: 201, json: async () => subs.map((_, i) => ({ token: `t${i}` })) };
    }
    // aluno imprime "3"; referência imprime "3\n" e "5\n"
    const b = (s) => Buffer.from(s).toString('base64');
    return {
      ok: true,
      status: 200,
      json: async () => ({
        submissions: [
          { status: { id: 3, description: 'Accepted' }, stdout: b('3\n') },
          { status: { id: 3, description: 'Accepted' }, stdout: b('4\n') },
          { status: { id: 3, description: 'Accepted' }, stdout: b('3\n') },
          { status: { id: 3, description: 'Accepted' }, stdout: b('5\n') },
        ],
      }),
    };
  };
  const res = await call(runTests, {
    code: 'aluno',
    reference: 'ref',
    validateReference: true,
    tests: [
      { input: '1 2', expected: '3' },
      { input: '2 3', expected: '6' }, // a IA errou: referência diz 5
    ],
  });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(sent.length, 4);
  assert.equal(sent[0].language_id, 54);
  assert.equal(res.body.correctedTests[1].expected, '5\n');
  assert.equal(res.body.passed, 1);
  assert.equal(res.body.results[1].status, 'Resposta errada');
});

test('run-tests: erro de compilação', async () => {
  const b = (s) => Buffer.from(s).toString('base64');
  globalThis.fetch = async (url, opts = {}) =>
    opts.method === 'POST'
      ? { ok: true, status: 201, json: async () => [{ token: 'a' }] }
      : {
          ok: true,
          status: 200,
          json: async () => ({ submissions: [{ status: { id: 6, description: 'Compilation Error' }, compile_output: b('erro: falta ;') }] }),
        };
  const res = await call(runTests, { code: 'x', tests: [{ input: '', expected: '' }] });
  assert.equal(res.body.compileError, 'erro: falta ;');
});

test('review-exercise: normaliza o veredito', async () => {
  globalThis.fetch = async () => geminiReply({ verdict: 'talvez', summary: 'ok', feedback: '## Está correto?' });
  const res = await call(reviewExercise, { code: 'int main(){}', exercise: { title: 'E' }, testSummary: { passed: 1, total: 2, results: [] } });
  assert.equal(res.body.verdict, 'parcial');
});

test('Gemini: tenta o próximo modelo quando o configurado não existe', async () => {
  process.env.GEMINI_MODEL = 'modelo-inexistente';
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    if (url.includes('modelo-inexistente')) return { ok: false, status: 404, json: async () => ({}) };
    return geminiReply({ verdict: 'correto', summary: 's', feedback: 'f' });
  };
  const res = await call(reviewExercise, { code: 'x', exercise: {} });
  assert.equal(res.body.verdict, 'correto');
  assert.equal(urls.length, 2);
  delete process.env.GEMINI_MODEL;
});
