// POST /api/generate-themes  { difficulty, avoidThemes: string[], topic?: { categoryId, topicId? } }
// Passo 1 da geração: escolhe 10 temas distintos e que não repetem o histórico (chamada rápida).
// Depois o navegador pede os exercícios em partes (/api/generate-exercises), para cada
// chamada caber no limite de tempo das funções da Vercel.

import { askJson } from './_lib/ai.js';
import { handler, requireDifficulty, DIFFICULTY_LABEL, HttpError } from './_lib/http.js';
import { LEVEL_GUIDE, SYSTEM_TEACHER, listAvoid, focusText } from './_lib/prompts.js';
import { readTopic } from './_lib/topic.js';

const COUNT = 10;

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
  const themes = (Array.isArray(data.themes) ? data.themes : [])
    .filter((t) => t && typeof t.theme === 'string')
    .slice(0, COUNT)
    .map((t) => ({ theme: t.theme.slice(0, 200), concept: String(t.concept || '').slice(0, 200) }));
  if (themes.length < COUNT) throw new HttpError(502, 'A IA não gerou temas suficientes. Tente de novo.');
  return themes;
}

export default handler(async (body) => {
  const difficulty = requireDifficulty(body.difficulty);
  const sel = readTopic(body.topic);
  return { difficulty, themes: await pickThemes(difficulty, body.avoidThemes, sel) };
});
