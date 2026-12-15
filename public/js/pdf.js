// Baixar a lista de exercícios em PDF, sem serviço pago: monta uma versão para impressão
// da lista e abre a janela de impressão do navegador, onde dá para escolher "Salvar como PDF".

import { h, md, mermaidSvg } from './render.js';

const LEVEL_LABEL = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' };
const STATUS_LABEL = { correto: 'correto', parcial: 'parcialmente correto', incorreto: 'incorreto' };

/** Nome de arquivo sugerido (o Chrome usa o título da página como nome do PDF). */
export function pdfFileName(item) {
  const date = new Date(item.createdAt || Date.now());
  const pad = (n) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const topic = item.topic?.label?.split(' › ').pop() || '';
  const slug = (s) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
  return ['lista', slug(LEVEL_LABEL[item.difficulty] || ''), slug(topic), day].filter(Boolean).join('-');
}

async function diagramBlock(source) {
  try {
    const box = h('div.p-diagram');
    box.innerHTML = await mermaidSvg(source, false);
    return box;
  } catch {
    return h('pre', source);
  }
}

function pair(title, a, b) {
  return h('div.p-pair', h('div', h('div.p-label', title[0]), h('pre', a)), h('div', h('div.p-label', title[1]), h('pre', b)));
}

/**
 * Monta o documento de impressão da lista.
 * opts: { solutions, hints, tests, reviews } — o que incluir além dos enunciados e exemplos.
 */
export async function buildListDocument(item, opts = {}) {
  const exercises = await Promise.all(
    item.exercises.map(async (ex, i) => {
      const status = STATUS_LABEL[ex.status];
      return h(
        'section.p-exercise',
        h(
          'h2',
          `${i + 1}. ${ex.title}`,
          opts.solutions && status ? h(`span.p-status.${ex.status}`, status) : null,
        ),
        ex.concept || ex.theme ? h('p.p-tags', [ex.concept, ex.theme].filter(Boolean).join(' · ')) : null,
        md(ex.statement),
        ex.diagram ? await diagramBlock(ex.diagram) : null,
        ex.inputFormat ? [h('h3', 'Entrada'), md(ex.inputFormat)] : null,
        ex.outputFormat ? [h('h3', 'Saída'), md(ex.outputFormat)] : null,
        ex.examples?.length
          ? [h('h3', ex.examples.length > 1 ? 'Exemplos' : 'Exemplo'), ex.examples.map((e) => pair(['Entrada', 'Saída'], e.input, e.output))]
          : null,
        opts.hints && ex.hint ? [h('h3', 'Dica'), md(ex.hint)] : null,
        opts.tests && ex.tests?.length
          ? [h('h3', 'Casos de teste'), ex.tests.map((t) => pair(['Entrada', 'Saída esperada'], t.input, t.expected))]
          : null,
        opts.solutions && ex.code?.trim() ? [h('h3', 'Minha resolução'), h('pre.p-code', ex.code)] : null,
        opts.solutions && ex.run && !ex.run.compileError
          ? h('p.p-muted', `Testes automáticos: ${ex.run.passed} de ${ex.run.total} passaram.`)
          : null,
        opts.reviews && ex.review ? [h('h3', 'Revisão da IA'), h('p', h('strong', ex.review.summary || '')), md(ex.review.feedback)] : null,
      );
    }),
  );

  const meta = [
    `Dificuldade: ${LEVEL_LABEL[item.difficulty] || item.difficulty}`,
    item.topic?.label ? `Tema: ${item.topic.label}` : null,
    `Criada em ${new Date(item.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' })}`,
  ].filter(Boolean);
  if (opts.solutions) {
    const done = item.exercises.filter((e) => e.status === 'correto').length;
    meta.push(`${done} de ${item.exercises.length} corretos`);
  }

  return h(
    'article.p-doc',
    h('header.p-head', h('h1', item.title || 'Lista de exercícios'), h('p.p-muted', meta.join(' · '))),
    h('p.p-muted', 'Resolva em C++17, lendo da entrada padrão (cin) e escrevendo na saída padrão (cout).'),
    exercises,
  );
}

/** Abre a janela de impressão só com a lista (o resto do site fica escondido pelo CSS de impressão). */
export async function printList(item, opts) {
  const doc = await buildListDocument(item, opts);
  document.getElementById('print-root')?.remove();
  const root = h('div', { id: 'print-root' }, doc);
  document.body.append(root);

  const oldTitle = document.title;
  document.title = pdfFileName(item);
  document.documentElement.classList.add('printing');
  const cleanup = () => {
    document.documentElement.classList.remove('printing');
    document.title = oldTitle;
    root.remove();
  };
  // Espera o navegador desenhar a versão de impressão antes de abrir a janela.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
  // Alguns navegadores (celular) não disparam afterprint; limpa depois de um tempo de qualquer jeito.
  setTimeout(() => document.documentElement.classList.contains('printing') && cleanup(), 60_000);
}
