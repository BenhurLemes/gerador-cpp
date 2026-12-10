// POST /api/review-project  { project, code?, githubUrl? }
// Análise por IA do projeto: requisitos que faltam, design (OO) e melhorias.

import { askJson } from './_lib/ai.js';
import { fetchRepoFiles } from './_lib/github.js';
import { handler, HttpError } from './_lib/http.js';
import { SYSTEM_REVIEWER } from './_lib/prompts.js';

export default handler(async (body) => {
  const p = body.project || {};
  let codeText;
  let source;
  if (typeof body.githubUrl === 'string' && body.githubUrl.trim()) {
    const repo = await fetchRepoFiles(body.githubUrl);
    source = `repositório ${repo.repo}${repo.truncated ? ' (parcial: só os primeiros arquivos)' : ''}`;
    codeText = repo.files.map((f) => `===== ${f.path} =====\n${f.content}`).join('\n\n');
  } else if (typeof body.code === 'string' && body.code.trim()) {
    if (body.code.length > 150_000) throw new HttpError(413, 'Código muito grande; use um link do GitHub.');
    source = 'código colado';
    codeText = body.code;
  } else {
    throw new HttpError(400, 'Envie o código ou um link do GitHub.');
  }

  const data = await askJson({
    system: SYSTEM_REVIEWER,
    temperature: 0.3,
    prompt: `Revise o projeto C++ do aluno (${source}).

# Projeto proposto: ${p.title || ''}
${String(p.description || '').slice(0, 6000)}

Requisitos obrigatórios:
${(p.requirements || []).map((r, i) => `${i + 1}. ${r}`).join('\n')}

Extras opcionais:
${(p.stretchGoals || []).map((r) => `- ${r}`).join('\n')}

# Código
${codeText}

Responda com JSON:
{
  "verdict": "completo" | "parcial" | "inicial",
  "summary": "uma frase de avaliação geral",
  "requirements": [{"requirement": "texto do requisito", "status": "ok" | "parcial" | "faltando", "note": "comentário curto"}],
  "feedback": "análise em Markdown com as seções: ## O que falta  ## Design (orientação a objetos, responsabilidades, acoplamento, uso da STL, RAII)  ## Melhorias (legibilidade, eficiência, boas práticas, organização do repositório/README/CMake)  ## Próximos passos. Mostre exemplos de código em \`\`\`cpp quando ajudar."
}`,
  });
  const verdict = ['completo', 'parcial', 'inicial'].includes(data.verdict) ? data.verdict : 'parcial';
  const reqs = (Array.isArray(data.requirements) ? data.requirements : []).slice(0, 30).map((r) => ({
    requirement: String(r?.requirement || '').slice(0, 500),
    status: ['ok', 'parcial', 'faltando'].includes(r?.status) ? r.status : 'parcial',
    note: String(r?.note || '').slice(0, 500),
  }));
  return {
    verdict,
    summary: String(data.summary || '').slice(0, 1000),
    requirements: reqs,
    feedback: String(data.feedback || '').slice(0, 30000),
    source,
  };
});
