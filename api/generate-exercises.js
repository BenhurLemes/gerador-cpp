// POST /api/generate-exercises  { difficulty, avoidThemes: string[], topic?: { categoryId, topicId? } }
// Gera 10 exercícios variados. Primeiro escolhe 10 temas distintos (rápido),
// depois gera os exercícios em duas chamadas paralelas para caber no tempo da Vercel.

import { askJson } from './_lib/ai.js';
import { handler, requireDifficulty, DIFFICULTY_LABEL, HttpError } from './_lib/http.js';
import { LEVEL_GUIDE, DIAGRAM_RULES, SYSTEM_TEACHER, TESTABLE_RULE, listAvoid } from './_lib/prompts.js';
import { readTopic } from './_lib/topic.js';
import { topicPrompt } from '../public/js/topics.js';

const COUNT = 10;

function focusText(sel) {
  if (!sel) return '';
  return `
FOCO OBRIGATÓRIO: todos os exercícios devem treinar o tema abaixo, cada um com um subtema ou ângulo diferente
(do uso básico ao mais elaborado, adaptado ao nível pedido).
${topicPrompt(sel)}
${TESTABLE_RULE}
`;
}

async function pickThemes(difficulty, avoid, sel) {
  const data = await askJson({
    system: SYSTEM_TEACHER,
    temperature: 1,
    prompt: `Escolha ${COUNT} temas DIFERENTES entre si para exercícios de programação em C++, nível ${DIFFICULTY_LABEL[difficulty]}.
${LEVEL_GUIDE[difficulty]}${sel ? '\n(Se o tema escolhido for além desse guia, use o guia só para calibrar a dificuldade.)' : ''}
${focusText(sel)}
Varie ${sel ? 'o subtema' : 'o conceito de programação treinado'} E o contexto da história (jogos, finanças, ciência, esportes, música, logística, biologia, etc.).
NÃO repita nem faça variações próximas destes temas já usados:
${listAvoid(avoid)}

Responda: {"themes": [{"theme": "nome curto do tema", "concept": "conceito de programação treinado"}]} com exatamente ${COUNT} itens.`,
  });
  const themes = Array.isArray(data.themes) ? data.themes.slice(0, COUNT) : [];
  if (themes.length < COUNT) throw new HttpError(502, 'A IA não gerou temas suficientes. Tente de novo.');
  return themes;
}

async function buildExercises(difficulty, themes, sel) {
  const data = await askJson({
    system: SYSTEM_TEACHER,
    temperature: 0.7,
    prompt: `Crie ${themes.length} exercícios de C++ nível ${DIFFICULTY_LABEL[difficulty]}, um para cada tema abaixo, na mesma ordem:
${themes.map((t, i) => `${i + 1}. ${t.theme} (conceito: ${t.concept})`).join('\n')}

${LEVEL_GUIDE[difficulty]}
${focusText(sel)}
${DIAGRAM_RULES}

Para cada exercício, produza:
- "title": título curto
- "theme": o tema (igual ao da lista)
- "concept": o conceito treinado
- "statement": enunciado em Markdown (contexto, tarefa, restrições). Pode conter tabelas Markdown.
- "inputFormat" e "outputFormat": descrição exata da entrada e saída
- "examples": 1 ou 2 exemplos {"input": "...", "output": "..."} (use \\n para quebras de linha)
- "diagram": diagrama Mermaid ou ""
- "tests": 5 casos de teste {"input": "...", "expected": "..."} cobrindo casos comuns e de borda (inclua os exemplos). A saída esperada deve ser exata.
- "reference": uma solução de referência completa em C++17 (com main) que passa em todos os testes
- "hint": uma dica curta sem entregar a resposta

Responda: {"exercises": [ ... ]}`,
  });
  const list = Array.isArray(data.exercises) ? data.exercises : [];
  return list.slice(0, themes.length);
}

function sanitize(ex, i) {
  const str = (v, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const pairs = (arr, a, b) =>
    (Array.isArray(arr) ? arr : [])
      .filter((x) => x && typeof x === 'object')
      .slice(0, 8)
      .map((x) => ({ [a]: str(x[a], 5000), [b]: str(x[b], 5000) }));
  return {
    id: `ex${i + 1}`,
    title: str(ex.title, 200) || `Exercício ${i + 1}`,
    theme: str(ex.theme, 200),
    concept: str(ex.concept, 200),
    statement: str(ex.statement),
    inputFormat: str(ex.inputFormat, 3000),
    outputFormat: str(ex.outputFormat, 3000),
    examples: pairs(ex.examples, 'input', 'output'),
    diagram: str(ex.diagram, 4000),
    tests: pairs(ex.tests, 'input', 'expected'),
    reference: str(ex.reference),
    hint: str(ex.hint, 1000),
  };
}

export default handler(async (body) => {
  const difficulty = requireDifficulty(body.difficulty);
  const sel = readTopic(body.topic);
  const themes = await pickThemes(difficulty, body.avoidThemes, sel);
  const half = Math.ceil(themes.length / 2);
  const [a, b] = await Promise.all([
    buildExercises(difficulty, themes.slice(0, half), sel),
    buildExercises(difficulty, themes.slice(half), sel),
  ]);
  const exercises = [...a, ...b].map(sanitize);
  if (exercises.length < 5) throw new HttpError(502, 'A IA gerou poucos exercícios. Tente de novo.');
  return { difficulty, exercises };
});
