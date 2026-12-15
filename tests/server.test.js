// Testes das funções serverless com fetch simulado (sem chamar Gemini/Judge0 de verdade).
// Rode com: npm test

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonLoose } from '../api/_lib/ai.js';
import { normalizeOutput, outputsMatch } from '../api/_lib/judge0.js';
import { parseGithubUrl } from '../api/_lib/github.js';
import { toResult } from '../api/_lib/wandbox.js';
import generateExercises from '../api/generate-exercises.js';
import runTests from '../api/run-tests.js';
import reviewExercise from '../api/review-exercise.js';
import studyGuide from '../api/study-guide.js';
import { CATEGORIES, TOPIC_COUNT, findTopic } from '../public/js/topics.js';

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

// Wandbox simulado: "aluno" soma os números; "ref" também, mas o teste 2 da IA está errado.
function fakeWandbox(handlerFn) {
  const sent = [];
  globalThis.fetch = async (url, opts) => {
    assert.match(url, /wandbox\.org\/api\/compile\.json$/);
    const body = JSON.parse(opts.body);
    sent.push(body);
    return { ok: true, status: 200, json: async () => handlerFn(body) };
  };
  return sent;
}
const sum = (stdin) => String(stdin.split(/\s+/).filter(Boolean).map(Number).reduce((a, b) => a + b, 0)) + '\n';

test('run-tests (Wandbox): usa a saída da referência como esperado e compara', async () => {
  delete process.env.JUDGE0_RAPIDAPI_KEY;
  const sent = fakeWandbox((b) => ({ status: '0', program_output: b.code === 'aluno' && b.stdin === '2 3' ? '6\n' : sum(b.stdin) }));
  const res = await call(runTests, {
    code: 'aluno',
    reference: 'ref',
    validateReference: true,
    tests: [
      { input: '1 2', expected: '3' },
      { input: '2 3', expected: '6' }, // a IA errou: a referência diz 5
    ],
  });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(sent.length, 4);
  assert.equal(sent[0].compiler, 'gcc-head');
  assert.match(sent[0]['compiler-option-raw'], /-std=c\+\+17/);
  assert.equal(res.body.correctedTests[1].expected, '5\n');
  assert.equal(res.body.passed, 1);
  assert.equal(res.body.results[1].status, 'Resposta errada');
});

test('run-tests (Wandbox): erro de compilação para no primeiro teste', async () => {
  delete process.env.JUDGE0_RAPIDAPI_KEY;
  const sent = fakeWandbox(() => ({ status: '1', compiler_error: 'prog.cc:1:1: error: expected ;' }));
  const res = await call(runTests, { code: 'x', tests: [{ input: '', expected: '' }, { input: '1', expected: '1' }] });
  assert.equal(res.body.compileError, 'prog.cc:1:1: error: expected ;');
  assert.equal(sent.length, 1);
});

test('Wandbox: warnings não contam como erro e falhas de execução são detectadas', () => {
  assert.equal(toResult({ status: '0', compiler_error: 'warning: unused', program_output: '1' }).kind, 'ok');
  assert.equal(toResult({ status: '139', signal: 'Segmentation fault', program_output: '' }).kind, 'runtime_error');
  assert.equal(toResult({ status: '137', signal: 'Killed' }).kind, 'timeout');
});

test('run-tests (Judge0 próprio): continua funcionando quando configurado', async () => {
  const b = (s) => Buffer.from(s).toString('base64');
  let n = 0;
  globalThis.fetch = async (url, opts = {}) => {
    assert.match(url, /rapidapi/);
    if (opts.method === 'POST') {
      n = JSON.parse(opts.body).submissions.length;
      return { ok: true, status: 201, json: async () => Array.from({ length: n }, (_, i) => ({ token: `t${i}` })) };
    }
    return { ok: true, status: 200, json: async () => ({ submissions: Array.from({ length: n }, () => ({ status: { id: 3, description: 'Accepted' }, stdout: b('3\n') })) }) };
  };
  const res = await call(runTests, { code: 'x', tests: [{ input: '1 2', expected: '3' }, { input: '0 3', expected: '3' }] });
  assert.equal(res.body.passed, 2, JSON.stringify(res.body));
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

test('catálogo de temas: ids únicos e todos com subtemas', () => {
  assert.ok(CATEGORIES.length >= 25 && TOPIC_COUNT >= 150, `${CATEGORIES.length} categorias, ${TOPIC_COUNT} temas`);
  const catIds = new Set(CATEGORIES.map((c) => c.id));
  assert.equal(catIds.size, CATEGORIES.length);
  for (const c of CATEGORIES) {
    assert.equal(new Set(c.topics.map((t) => t.id)).size, c.topics.length, c.id);
    for (const t of c.topics) assert.ok(t.name && t.description && t.subtopics.length >= 3, `${c.id}/${t.id}`);
  }
  assert.equal(findTopic('oop', 'heranca').topic.name, 'Herança');
  assert.equal(findTopic('oop', 'nao-existe'), null);
});

test('generate-exercises: com tema, o prompt foca nele', async () => {
  const prompts = [];
  globalThis.fetch = async (url, opts) => {
    const prompt = JSON.parse(opts.body).contents[0].parts[0].text;
    prompts.push(prompt);
    if (prompt.startsWith('Escolha')) return geminiReply({ themes: Array.from({ length: 10 }, (_, i) => ({ theme: `T${i}`, concept: 'c' })) });
    const n = (prompt.match(/^\d+\. /gm) || []).length;
    return geminiReply({ exercises: Array.from({ length: n }, (_, i) => ({ title: `E${i}` })) });
  };
  const res = await call(generateExercises, { difficulty: 'facil', topic: { categoryId: 'grafica', topicId: 'rasterizacao' } });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(prompts.length, 3);
  for (const p of prompts) {
    assert.match(p, /FOCO OBRIGATÓRIO/);
    assert.match(p, /Rasterização/);
    assert.match(p, /SIMULE/);
  }
});

test('generate-exercises: tema desconhecido → 400', async () => {
  const res = await call(generateExercises, { difficulty: 'facil', topic: { categoryId: 'xyz' } });
  assert.equal(res.statusCode, 400);
});

test('study-guide: gera e normaliza a revisão do tema', async () => {
  let prompt;
  globalThis.fetch = async (url, opts) => {
    prompt = JSON.parse(opts.body).contents[0].parts[0].text;
    return geminiReply({
      title: 'Ponteiros',
      summary: 's',
      guide: '## Ideia central',
      keyPoints: ['a', 2, 'b'],
      quiz: [{ question: 'q', answer: 'r' }, 'lixo'],
    });
  };
  const res = await call(studyGuide, { topic: { categoryId: 'memoria', topicId: 'ponteiros' }, difficulty: 'medio' });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.match(prompt, /Ponteiros e aritmética de ponteiros/);
  assert.deepEqual(res.body.topic, { categoryId: 'memoria', topicId: 'ponteiros', label: 'Ponteiros e gerenciamento de memória › Ponteiros e aritmética de ponteiros' });
  assert.deepEqual(res.body.guide.keyPoints, ['a', 'b']);
  assert.equal(res.body.guide.quiz.length, 1);
  assert.equal(res.body.guide.diagram, '');
});

test('study-guide: exige um tema', async () => {
  const res = await call(studyGuide, { difficulty: 'facil' });
  assert.equal(res.statusCode, 400);
});
