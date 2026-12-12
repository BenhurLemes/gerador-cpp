// POST /api/run-tests  { code, tests: [{input, expected}], reference?, validateReference? }
// Compila e executa o código do aluno em cada caso de teste via Judge0.
// Se "validateReference" vier true, roda também a solução de referência no mesmo lote
// e usa a saída dela como resposta esperada (corrige testes que a IA errou).

import { runBatch, outputsMatch, judge0Configured } from './_lib/judge0.js';
import { handler, requireString, HttpError } from './_lib/http.js';

const OK = 3; // "Accepted": executou sem erro (não mandamos expected_output ao Judge0)
const COMPILE_ERROR = 6;

export default handler(async (body) => {
  if (!judge0Configured()) {
    throw new HttpError(503, 'Judge0 não configurado no servidor (JUDGE0_RAPIDAPI_KEY).');
  }
  const code = requireString(body.code, 'code', 100_000);
  const tests = (Array.isArray(body.tests) ? body.tests : []).slice(0, 10).map((t) => ({
    input: String(t?.input ?? ''),
    expected: String(t?.expected ?? ''),
  }));
  if (!tests.length) throw new HttpError(400, 'Este exercício não tem casos de teste.');

  const validate = Boolean(body.validateReference && typeof body.reference === 'string' && body.reference.trim());
  const jobs = tests.map((t) => ({ code, stdin: t.input }));
  if (validate) jobs.push(...tests.map((t) => ({ code: body.reference, stdin: t.input })));

  const results = await runBatch(jobs);
  const mine = results.slice(0, tests.length);
  const ref = validate ? results.slice(tests.length) : [];

  // Ajusta as saídas esperadas com base na referência, se ela rodou sem erro.
  let correctedTests = null;
  if (validate && ref.every((r) => r.statusId === OK)) {
    correctedTests = tests.map((t, i) => ({ input: t.input, expected: ref[i].stdout }));
  }
  const finalTests = correctedTests || tests;

  if (mine[0]?.statusId === COMPILE_ERROR) {
    return {
      compileError: mine[0].compileOutput || mine[0].message || 'Erro de compilação.',
      results: [],
      passed: 0,
      total: finalTests.length,
      correctedTests,
    };
  }

  const out = mine.map((r, i) => {
    const passed = r.statusId === OK && outputsMatch(r.stdout, finalTests[i].expected);
    return {
      input: finalTests[i].input,
      expected: finalTests[i].expected,
      actual: r.stdout,
      stderr: (r.stderr || r.message || '').slice(0, 2000),
      status: passed ? 'Passou' : r.statusId === OK ? 'Resposta errada' : r.status,
      passed,
      time: r.time,
      memory: r.memory,
    };
  });

  return {
    compileError: null,
    results: out,
    passed: out.filter((r) => r.passed).length,
    total: out.length,
    correctedTests,
  };
});
