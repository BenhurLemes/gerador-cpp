// Gera TEMAS.md a partir do catálogo em public/js/topics.js.
// Uso: node scripts/gerar-temas.mjs  (reescreve TEMAS.md na raiz do repositório)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATEGORIES, TOPIC_COUNT } from '../public/js/topics.js';

export function temasMarkdown() {
  const lines = [
    '# Temas de programação para exercícios em C++',
    '',
    `${TOPIC_COUNT} temas em ${CATEGORIES.length} categorias. É a mesma lista que o app mostra na tela **Temas** (ela fica em \`public/js/topics.js\`).`,
    '',
    ...CATEGORIES.map((c, i) => `${i + 1}. [${c.emoji} ${c.name}](#${c.id})`),
  ];
  for (const c of CATEGORIES) {
    lines.push('', `<a id="${c.id}"></a>`, `## ${c.emoji} ${c.name}`, '', c.description, '',
      '| Tema | O que é | Subtemas |', '|---|---|---|',
      ...c.topics.map((t) => `| **${t.name}** | ${t.description} | ${t.subtopics.join(' · ')} |`));
  }
  return lines.join('\n') + '\n';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(new URL('../TEMAS.md', import.meta.url), temasMarkdown());
  console.log(`TEMAS.md: ${TOPIC_COUNT} temas em ${CATEGORIES.length} categorias`);
}
