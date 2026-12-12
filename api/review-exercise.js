// POST /api/review-exercise  { exercise, code, testSummary }
// Análise por IA: está correto? melhorias? se errado, como deveria ser e por quê.

import { askJson } from './_lib/ai.js';
import { handler, requireString } from './_lib/http.js';
import { SYSTEM_REVIEWER } from './_lib/prompts.js';

export default handler(async (body) => {
  const code = requireString(body.code, 'code', 100_000);
  const ex = body.exercise || {};
  const summary = body.testSummary;

  let testsText = 'Os testes automáticos não foram executados.';
  if (summary?.compileError) {
    testsText = `O código NÃO compilou. Saída do compilador:\n${String(summary.compileError).slice(0, 4000)}`;
  } else if (summary && Array.isArray(summary.results)) {
    testsText =
      `Testes automáticos: ${summary.passed}/${summary.total} passaram.\n` +
      summary.results
        .slice(0, 10)
        .map(
          (r, i) =>
            `Teste ${i + 1} [${r.status}]\nentrada:\n${String(r.input).slice(0, 800)}\nesperado:\n${String(r.expected).slice(0, 800)}\nobtido:\n${String(r.actual).slice(0, 800)}${r.stderr ? `\nstderr: ${String(r.stderr).slice(0, 400)}` : ''}`,
        )
        .join('\n\n');
  }

  const data = await askJson({
    system: SYSTEM_REVIEWER,
    temperature: 0.3,
    prompt: `Revise a resolução do aluno para o exercício abaixo.

# Exercício: ${ex.title || ''}
${String(ex.statement || '').slice(0, 8000)}

Entrada: ${String(ex.inputFormat || '').slice(0, 2000)}
Saída: ${String(ex.outputFormat || '').slice(0, 2000)}

# Solução de referência (só para você, não precisa copiar)
\`\`\`cpp
${String(ex.reference || '(não disponível)').slice(0, 10000)}
\`\`\`

# Resultado dos testes
${testsText}

# Código do aluno
\`\`\`cpp
${code}
\`\`\`

Avalie levando em conta os testes. Responda com JSON:
{
  "verdict": "correto" | "parcial" | "incorreto",
  "summary": "uma frase com o veredito",
  "feedback": "análise em Markdown com as seções: ## Está correto?  ## Melhorias (legibilidade, eficiência/complexidade, boas práticas de C++ moderno)  e, SE estiver errado ou parcial, ## Como deveria ser (explique o porquê e mostre o código corrigido em \`\`\`cpp)"
}`,
  });

  const verdict = ['correto', 'parcial', 'incorreto'].includes(data.verdict) ? data.verdict : 'parcial';
  return {
    verdict,
    summary: String(data.summary || '').slice(0, 1000),
    feedback: String(data.feedback || '').slice(0, 30000),
  };
});
