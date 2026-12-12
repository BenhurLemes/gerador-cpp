// POST /api/run-tests  { code, tests: [{input, expected}], reference?, validateReference? }
// Compila e executa o código do aluno em cada caso de teste (Wandbox por padrão).
// Se "validateReference" vier true, roda também a solução de referência
// e usa a saída dela como resposta esperada (corrige testes que a IA errou).

import { runJobs, outputsMatch } from './_lib/runner.js';
import { handler, requireString, HttpError } from './_lib/http.js';

export default handler(async (body) => {
  const code = requireString(body.code, 'code', 100_000);
  const tests = (Array.isArray(body.tests) ? body.tests : []).slice(0, 10).map((t) => ({
    input: String(t?.input ?? ''),
    expected: String(t?.expected ?? ''),
  }));
  if (!tests.length) throw new HttpError(400, 'Este exercício não tem casos de teste.');

  const validate = Boolean(body.validateReference && typeof body.reference === 'string' && body.reference.trim());

  // Primeiro roda o código do aluno no 1º teste: se não compilar, não gasta os outros.
  const [first] = await runJobs([{ code, stdin: tests[0].input }]);
  if (first.kind === 'compile_error') {
    return { compileError: first.compileOutput || 'Erro de compilação.', results: [], passed: 0, total: tests.length, correctedTests: null };
  }

  const jobs = tests.slice(1).map((t) => ({ code, stdin: t.input }));
  if (validate) jobs.push(...tests.map((t) => ({ code: body.reference, stdin: t.input })));
  const rest = await runJobs(jobs);
  const mine = [first, ...rest.slice(0, tests.length - 1)];
  const ref = validate ? rest.slice(tests.length - 1) : [];

  // Ajusta as saídas esperadas com base na referência, se ela rodou sem erro em todos.
  let correctedTests = null;
  if (validate && ref.length === tests.length && ref.every((r) => r.kind === 'ok')) {
    correctedTests = tests.map((t, i) => ({ input: t.input, expected: ref[i].stdout }));
  }
  const finalTests = correctedTests || tests;

  const out = mine.map((r, i) => {
    const passed = r.kind === 'ok' && outputsMatch(r.stdout, finalTests[i].expected);
    return {
      input: finalTests[i].input,
      expected: finalTests[i].expected,
      actual: r.stdout,
      stderr: (r.stderr || '').slice(0, 2000),
      status: passed ? 'Passou' : r.kind === 'ok' ? 'Resposta errada' : r.status,
      passed,
      time: r.time,
    };
  });

  return { compileError: null, results: out, passed: out.filter((r) => r.passed).length, total: out.length, correctedTests };
});
