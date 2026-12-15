// POST /api/study-guide  { topic: { categoryId, topicId? }, difficulty }
// Gera um guia de estudo curto sobre o tema, para revisar antes de fazer os exercícios.
// O limite de uma revisão por dia é controlado no navegador (localStorage).

import { askJson } from './_lib/ai.js';
import { handler, requireDifficulty, DIFFICULTY_LABEL } from './_lib/http.js';
import { DIAGRAM_RULES, SYSTEM_TEACHER } from './_lib/prompts.js';
import { readTopic } from './_lib/topic.js';
import { topicPrompt, topicLabel } from '../public/js/topics.js';

export default handler(async (body) => {
  const difficulty = requireDifficulty(body.difficulty || 'facil');
  const sel = readTopic(body.topic, { required: true });
  const data = await askJson({
    system: SYSTEM_TEACHER,
    temperature: 0.5,
    prompt: `Escreva uma REVISÃO DE ESTUDO em C++ para um estudante que vai fazer exercícios deste tema e ainda não o domina.
${topicPrompt(sel)}
Nível dos exercícios que ele vai fazer: ${DIFFICULTY_LABEL[difficulty]}.

A revisão deve ser lida em 10 a 15 minutos. Seja didático, direto e concreto, com exemplos em C++17 completos e curtos.
${DIAGRAM_RULES}

Responda com JSON:
{
  "title": "título da revisão",
  "summary": "em uma ou duas frases, o que é o tema e para que serve",
  "guide": "Markdown com as seções: ## Ideia central, ## Como funciona em C++ (com exemplo de código), ## Passo a passo / receita para resolver problemas, ## Complexidade e quando usar (se fizer sentido), ## Erros comuns. Use tabelas Markdown quando ajudarem.",
  "keyPoints": ["5 a 8 pontos-chave para lembrar"],
  "diagram": "diagrama Mermaid ou ''",
  "quiz": [{"question": "pergunta rápida de fixação", "answer": "resposta curta"}] (3 a 5 itens),
  "nextSteps": ["2 a 4 sugestões do que praticar ou estudar depois"]
}`,
  });
  const str = (v, max = 30000) => (typeof v === 'string' ? v.slice(0, max) : '');
  const arr = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 12).map((x) => x.slice(0, 500)) : []);
  return {
    difficulty,
    topic: { categoryId: sel.category.id, topicId: sel.topic?.id || null, label: topicLabel(sel) },
    guide: {
      title: str(data.title, 200) || `Revisão: ${topicLabel(sel)}`,
      summary: str(data.summary, 1000),
      body: str(data.guide),
      keyPoints: arr(data.keyPoints),
      diagram: str(data.diagram, 4000),
      quiz: (Array.isArray(data.quiz) ? data.quiz : [])
        .filter((q) => q && typeof q === 'object')
        .slice(0, 8)
        .map((q) => ({ question: str(q.question, 1000), answer: str(q.answer, 3000) })),
      nextSteps: arr(data.nextSteps),
    },
  };
});
