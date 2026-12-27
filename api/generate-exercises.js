// POST /api/generate-exercises  { difficulty, themes: [{theme, concept}], topic?: { categoryId, topicId? } }  (até 3 temas por chamada)
// Passo 2 da geração: escreve os exercícios (enunciado, testes e solução de referência)
// para os temas recebidos. O navegador chama várias vezes em paralelo, com poucos temas
// por vez, para cada chamada terminar bem antes do limite de 60 s da Vercel.

import { askJson } from './_lib/ai.js';
import { handler, requireDifficulty, DIFFICULTY_LABEL, HttpError } from './_lib/http.js';
import { LEVEL_GUIDE, DIAGRAM_RULES, SYSTEM_TEACHER, focusText } from './_lib/prompts.js';
import { readTopic } from './_lib/topic.js';

const MAX_PER_CALL = 3;

/** Às vezes a IA devolve a lista direto, sem o objeto {"exercises": [...]}. */
function exerciseList(data) {
  const list = Array.isArray(data) ? data : data?.exercises;
  return Array.isArray(list) ? list.filter((ex) => ex && typeof ex === 'object') : [];
}

async function buildExercises(difficulty, themes, sel) {
  const data = await askJson({
    system: SYSTEM_TEACHER,
    temperature: 0.7,
    isValid: (d) => exerciseList(d).length > 0,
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
  return exerciseList(data).slice(0, themes.length);
}

function sanitize(ex, i) {
  const str = (v, max = 20000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const pairs = (arr, a, b) =>
    (Array.isArray(arr) ? arr : [])
      .filter((x) => x && typeof x === 'object')
      .slice(0, 8)
      .map((x) => ({ [a]: str(x[a], 5000), [b]: str(x[b], 5000) }));
  return {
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
  const themes = (Array.isArray(body.themes) ? body.themes : [])
    .filter((t) => t && typeof t.theme === 'string' && t.theme.trim())
    .slice(0, MAX_PER_CALL)
    .map((t) => ({ theme: t.theme.slice(0, 200), concept: String(t.concept || '').slice(0, 200) }));
  if (!themes.length) throw new HttpError(400, 'Nenhum tema recebido.');
  const exercises = (await buildExercises(difficulty, themes, sel)).map(sanitize);
  if (!exercises.length) throw new HttpError(502, 'A IA não gerou os exercícios. Tente de novo.');
  return { difficulty, exercises };
});
