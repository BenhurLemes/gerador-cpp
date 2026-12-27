// Testes das funções serverless com fetch simulado (sem chamar Gemini/Judge0 de verdade).
// Rode com: npm test

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { parseJsonLoose } from '../api/_lib/ai.js';
import { normalizeOutput, outputsMatch } from '../api/_lib/judge0.js';
import { parseGithubUrl } from '../api/_lib/github.js';
import { toResult } from '../api/_lib/wandbox.js';
import generateExercises from '../api/generate-exercises.js';
import generateThemes from '../api/generate-themes.js';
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

test('generate-themes: devolve 10 temas e repassa os temas usados', async () => {
  let prompt = '';
  let body;
  globalThis.fetch = async (url, opts) => {
    body = JSON.parse(opts.body);
    prompt = body.contents[0].parts[0].text;
    return geminiReply({ themes: Array.from({ length: 12 }, (_, i) => ({ theme: `T${i}`, concept: 'laços' })) });
  };
  const res = await call(generateThemes, { difficulty: 'medio', avoidThemes: ['Fibonacci — coelhos'] });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(res.body.themes.length, 10);
  assert.match(prompt, /Fibonacci — coelhos/);
  // modelo padrão com raciocínio mínimo para responder rápido
  assert.deepEqual(body.generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });
});

test('generate-exercises: gera só os temas recebidos (no máximo 3 por chamada)', async () => {
  let prompt = '';
  globalThis.fetch = async (url, opts) => {
    prompt = JSON.parse(opts.body).contents[0].parts[0].text;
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
  const themes = Array.from({ length: 5 }, (_, i) => ({ theme: `T${i}`, concept: 'c' }));
  const res = await call(generateExercises, { difficulty: 'facil', themes });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(res.body.exercises.length, 3);
  assert.equal(res.body.exercises[0].evil, undefined);
  assert.equal((await call(generateExercises, { difficulty: 'facil', themes: [] })).statusCode, 400);
});

test('Gemini: modelo sobrecarregado (503) passa para o próximo', async () => {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    if (urls.length === 1) return { ok: false, status: 503, json: async () => ({}) };
    return geminiReply({ verdict: 'correto', summary: 's', feedback: 'f' });
  };
  const res = await call(reviewExercise, { code: 'x', exercise: {} });
  assert.equal(res.body.verdict, 'correto');
  assert.notEqual(urls[1], urls[0]);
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

test('geração em partes: com tema, os prompts de temas e de exercícios focam nele', async () => {
  const prompts = [];
  globalThis.fetch = async (url, opts) => {
    const prompt = JSON.parse(opts.body).contents[0].parts[0].text;
    prompts.push(prompt);
    if (prompt.startsWith('Escolha')) return geminiReply({ themes: Array.from({ length: 10 }, (_, i) => ({ theme: `T${i}`, concept: 'c' })) });
    const n = (prompt.match(/^\d+\. /gm) || []).length;
    return geminiReply({ exercises: Array.from({ length: n }, (_, i) => ({ title: `E${i}` })) });
  };
  const topic = { categoryId: 'grafica', topicId: 'rasterizacao' };
  const t = await call(generateThemes, { difficulty: 'facil', topic });
  assert.equal(t.statusCode, 200, JSON.stringify(t.body));
  const e = await call(generateExercises, { difficulty: 'facil', themes: t.body.themes.slice(0, 3), topic });
  assert.equal(e.statusCode, 200, JSON.stringify(e.body));
  assert.equal(e.body.exercises.length, 3);
  assert.equal(prompts.length, 2);
  for (const p of prompts) {
    assert.match(p, /FOCO OBRIGATÓRIO/);
    assert.match(p, /Rasterização/);
    assert.match(p, /SIMULE/);
  }
});

test('generate-exercises: tema desconhecido → 400', async () => {
  const res = await call(generateExercises, { difficulty: 'facil', themes: [{ theme: 'T', concept: 'c' }], topic: { categoryId: 'xyz' } });
  assert.equal(res.statusCode, 400);
  assert.equal((await call(generateThemes, { difficulty: 'facil', topic: { categoryId: 'xyz' } })).statusCode, 400);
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

const TEMAS = Array.from({ length: 10 }, (_, i) => ({ theme: `T${i}`, concept: 'c' }));
const modelOf = (url) => decodeURIComponent(String(url).match(/models\/([^:]+):/)[1]);

test('Gemini: modelo que trava passa para o próximo dentro do prazo', async (t) => {
  const timeouts = [];
  t.mock.method(AbortSignal, 'timeout', (ms) => {
    timeouts.push(ms);
    return new AbortController().signal;
  });
  const tried = [];
  globalThis.fetch = async (url) => {
    tried.push(modelOf(url));
    if (tried.length === 1) throw new DOMException('timeout', 'TimeoutError');
    return geminiReply({ themes: TEMAS });
  };
  const res = await call(generateThemes, { difficulty: 'facil' });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(tried.length, 2);
  assert.notEqual(tried[0], tried[1]);
  assert.ok(timeouts[0] <= 25_000);
});

test('Gemini: corpo que trava depois dos cabeçalhos também conta como demora', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    if (++calls > 1) return geminiReply({ themes: TEMAS });
    return { ok: true, status: 200, json: async () => { throw new DOMException('timeout', 'TimeoutError'); } };
  };
  const res = await call(generateThemes, { difficulty: 'facil' });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
});

test('Gemini: nova tentativa por JSON inválido usa o mesmo prazo de 50 s', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    t.mock.timers.setTime(calls * 24_000);
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'não é json' }] } }] }) };
  };
  const seen = [];
  t.mock.method(AbortSignal, 'timeout', (ms) => (seen.push(ms), new AbortController().signal));
  const res = await call(generateThemes, { difficulty: 'facil' });
  assert.equal(res.statusCode, 502);
  assert.deepEqual(seen, [25_000, 25_000]);
  // Com pouco tempo restante, o segundo pedido recebe só o que sobrou.
  calls = 0;
  seen.length = 0;
  t.mock.timers.setTime(0);
  globalThis.fetch = async () => {
    t.mock.timers.setTime(40_000);
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'não é json' }] } }] }) };
  };
  await call(generateThemes, { difficulty: 'facil' });
  assert.deepEqual(seen, [25_000, 10_000]);
});

test('Gemini: limite por minuto (429) em um modelo tenta o próximo', async () => {
  let calls = 0;
  globalThis.fetch = async () =>
    ++calls === 1 ? { ok: false, status: 429, json: async () => ({}) } : geminiReply({ themes: TEMAS });
  const res = await call(generateThemes, { difficulty: 'facil' });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  globalThis.fetch = async () => ({ ok: false, status: 429, json: async () => ({}) });
  assert.equal((await call(generateThemes, { difficulty: 'facil' })).statusCode, 429);
});

test('Gemini: cada modelo recebe o thinking que aceita, e nenhum modelo desligado é usado', async () => {
  const sent = {};
  globalThis.fetch = async (url, opts) => {
    sent[modelOf(url)] = JSON.parse(opts.body).generationConfig;
    return { ok: false, status: 503, json: async () => ({}) };
  };
  process.env.GEMINI_MODEL = 'gemini-3.8-flash';
  try {
    await call(generateThemes, { difficulty: 'facil' });
  } finally {
    delete process.env.GEMINI_MODEL;
  }
  assert.deepEqual(sent['gemini-3.8-flash'].thinkingConfig, { thinkingLevel: 'low' });
  assert.deepEqual(sent['gemini-3.5-flash-lite'].thinkingConfig, { thinkingLevel: 'minimal' });
  assert.equal('temperature' in sent['gemini-3.5-flash-lite'], false);
  assert.deepEqual(sent['gemini-2.5-flash'].thinkingConfig, { thinkingBudget: 0 });
  assert.equal(sent['gemini-2.5-flash'].temperature, 1);
  assert.equal('gemini-2.0-flash' in sent, false);
});

test('parseJsonLoose conserta barras invertidas de LaTeX sem mexer nas válidas', () => {
  const raw = String.raw`{"a": "$N \le 10 \cdot 2$", "b": "x\ny\\n \"q\" \u00e9"}`;
  assert.deepEqual(parseJsonLoose(raw), { a: String.raw`$N \le 10 \cdot 2$`, b: 'x\ny\\n "q" é' });
});

test('generate-exercises: aceita a lista sem o objeto e tenta de novo se vier vazia', async () => {
  const replies = [{ exercises: [] }, [{ title: 'A' }]];
  let calls = 0;
  globalThis.fetch = async () => geminiReply(replies[calls++]);
  const res = await call(generateExercises, { difficulty: 'facil', themes: [{ theme: 'T', concept: 'c' }] });
  assert.equal(res.statusCode, 200, JSON.stringify(res.body));
  assert.equal(calls, 2);
  assert.equal(res.body.exercises[0].title, 'A');
});
