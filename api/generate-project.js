// POST /api/generate-project  { difficulty, avoidThemes: string[], topic?: { categoryId, topicId? } }
// Gera uma ideia de projeto em C++ para o portfólio, diferente das anteriores.

import { askJson } from './_lib/ai.js';
import { handler, requireDifficulty, DIFFICULTY_LABEL } from './_lib/http.js';
import { DIAGRAM_RULES, SYSTEM_TEACHER, listAvoid } from './_lib/prompts.js';
import { readTopic } from './_lib/topic.js';
import { topicPrompt } from '../public/js/topics.js';

const SCOPE = {
  facil: 'Fácil: um programa de terminal de 1 a 3 arquivos (até ~300 linhas), com structs/funções, menus, arquivos de texto simples.',
  medio: 'Médio: projeto com várias classes (orientação a objetos), separação .h/.cpp, STL, persistência em arquivo, CMake, ~500 a 1500 linhas.',
  dificil:
    'Difícil: projeto robusto com arquitetura em camadas, padrões de projeto, algoritmos/estruturas de dados não triviais, testes unitários, CMake, possivelmente concorrência ou rede.',
};

export default handler(async (body) => {
  const difficulty = requireDifficulty(body.difficulty);
  const sel = readTopic(body.topic);
  const data = await askJson({
    system: SYSTEM_TEACHER,
    temperature: 1,
    prompt: `Proponha UMA ideia de projeto em C++17 para enriquecer o portfólio no GitHub de um estudante, nível ${DIFFICULTY_LABEL[difficulty]}.
${SCOPE[difficulty]}
${sel ? `O projeto deve praticar principalmente este tema:\n${topicPrompt(sel)}\n` : ''}Ela deve ser original e diferente destas ideias já usadas:
${listAvoid(body.avoidThemes)}

${DIAGRAM_RULES}
Para projetos, um diagrama de classes ("classDiagram") ou de fluxo costuma ajudar.

Responda com JSON:
{
  "title": "nome do projeto",
  "theme": "tema em poucas palavras",
  "summary": "uma frase",
  "description": "descrição em Markdown: contexto, o que o programa faz, exemplo de uso no terminal",
  "requirements": ["requisito obrigatório 1", "..."],
  "stretchGoals": ["extra opcional 1", "..."],
  "concepts": ["conceito de C++ praticado", "..."],
  "structure": "estrutura sugerida de pastas/arquivos em Markdown (bloco de código)",
  "diagram": "diagrama Mermaid ou ''",
  "submission": "texto" ou "github" (texto se cabe em um arquivo, github se tem vários arquivos)
}`,
  });
  const str = (v, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 20).map((x) => x.slice(0, 500)) : []);
  return {
    difficulty,
    project: {
      title: str(data.title, 200) || 'Projeto',
      theme: str(data.theme, 200),
      summary: str(data.summary, 1000),
      description: str(data.description),
      requirements: arr(data.requirements),
      stretchGoals: arr(data.stretchGoals),
      concepts: arr(data.concepts),
      structure: str(data.structure, 5000),
      diagram: str(data.diagram, 4000),
      submission: data.submission === 'github' ? 'github' : 'texto',
    },
  };
});
