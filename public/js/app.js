// Aplicação principal: landing, temas, revisões, lista de exercícios, projeto e histórico.

import { api, onPasswordNeeded } from './api.js';
import * as store from './storage.js';
import { h, md, diagram, toast, loading, callout, formatDate } from './render.js';
import { printList } from './pdf.js';
import { CATEGORIES, TOPIC_COUNT, findTopic, topicLabel } from './topics.js';

const LEVELS = [
  ['facil', 'Fácil'],
  ['medio', 'Médio'],
  ['dificil', 'Difícil'],
];
const LEVEL_LABEL = Object.fromEntries(LEVELS);

const state = store.loadState();
let view = state.current ? 'item' : 'home'; // 'home' | 'item' | 'topics' | 'guide'
let difficulty = localStorage.getItem('gcpp:difficulty') || 'facil';
let generating = null; // 'exercises' | 'project' | null
let serverStatus = null;
const busy = new Map(); // id do exercício/projeto → texto de progresso
let topicChoice = store.getTopicChoice(); // { categoryId, topicId } ou null = variado
let guides = store.loadGuides();
let guideId = null; // revisão aberta
let generatingGuide = null; // nome do tema enquanto a revisão é gerada
let topicFilter = '';

/** Seleção atual do catálogo (descarta escolhas que não existem mais). */
function currentSel() {
  if (!topicChoice) return null;
  const sel = findTopic(topicChoice.categoryId, topicChoice.topicId);
  if (!sel) {
    topicChoice = null;
    store.setTopicChoice(null);
  }
  return sel;
}
const choiceOf = (sel) => (sel ? { categoryId: sel.category.id, topicId: sel.topic?.id || null } : null);
const shortName = (sel) => (sel ? sel.topic?.name || sel.category.name : '');

const $ = (id) => document.getElementById(id);
const save = () => store.saveState(state);

// ---------------------------------------------------------------- Sidebar

function progressOf(item) {
  if (item.type === 'exercises') {
    const done = item.exercises.filter((e) => e.status === 'correto').length;
    return `${done}/${item.exercises.length}`;
  }
  return { completo: '✓', parcial: '…', inicial: '…' }[item.status] || '';
}

function navItem(item, active) {
  return h(
    'button.nav-item',
    {
      class: active ? 'active' : '',
      title: item.title,
      onclick: () => {
        if (!active) store.reopen(state, item.id);
        save();
        view = 'item';
        closeSidebar();
        render();
      },
    },
    h('span', item.type === 'exercises' ? '📝' : '🏗️'),
    h('span.nav-title', item.title),
    h('span.nav-meta', progressOf(item)),
  );
}

function renderSidebar() {
  $('current-entry').replaceChildren(
    state.current ? navItem(state.current, view === 'item') : h('div.empty-note', 'Nada gerado ainda.'),
  );
  $('history').replaceChildren(
    ...(state.history.length
      ? state.history.map((item) => h('li', navItem(item, false)))
      : [h('li.empty-note', 'Listas e projetos anteriores aparecem aqui.')]),
  );
  $('clear-history').hidden = !state.history.length;
  $('topics-link').classList.toggle('active', view === 'topics');
  const usedToday = store.todaysGuide(guides);
  $('review-badge').textContent = usedToday ? 'usada hoje' : '1 disponível hoje';
  $('review-badge').className = `badge ${usedToday ? '' : 'on'}`;
  $('guides').replaceChildren(
    ...(guides.length
      ? guides.map((g) =>
          h(
            'li',
            h(
              'button.nav-item',
              {
                class: view === 'guide' && guideId === g.id ? 'active' : '',
                title: g.title,
                onclick: () => openGuide(g.id),
              },
              h('span', '📖'),
              h('span.nav-title', g.topic?.label?.split(' › ').pop() || g.title),
              h('span.nav-meta', new Date(g.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })),
            ),
          ),
        )
      : [h('li.empty-note', 'Suas revisões de tema aparecem aqui.')]),
  );
  if (serverStatus) {
    const ai = serverStatus.ai;
    $('status-line').textContent =
      `IA (${ai.provider}): ${ai.configured ? 'ok' : 'sem chave'} · Compilador: ${serverStatus.runner?.name || '?'}`;
  }
}

// ---------------------------------------------------------------- Controles

function difficultyPicker() {
  return h(
    'div.segmented',
    { role: 'group', 'aria-label': 'Dificuldade' },
    LEVELS.map(([value, label]) =>
      h('button', {
        text: label,
        'aria-pressed': String(difficulty === value),
        onclick: (e) => {
          difficulty = value;
          localStorage.setItem('gcpp:difficulty', value);
          for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        },
      }),
    ),
  );
}

function topicPicker() {
  const sel = currentSel();
  return h(
    'div.topic-picker',
    h(
      'button.btn',
      { title: 'Escolher o tema dos exercícios', onclick: () => go('topics') },
      '🎯 ',
      h('span.muted', 'Tema: '),
      h('strong', sel ? shortName(sel) : 'Variado'),
    ),
    sel ? h('button.icon-btn', { title: 'Voltar para temas variados', 'aria-label': 'Limpar tema', onclick: () => chooseTopic(null) }, '✕') : null,
  );
}

function chooseTopic(sel, goHome = false) {
  topicChoice = choiceOf(sel);
  store.setTopicChoice(topicChoice);
  if (goHome) {
    toast(sel ? `Tema escolhido: ${topicLabel(sel)}` : 'Temas variados.');
    view = state.current && view === 'item' ? 'item' : 'home';
  }
  render();
  if (goHome) window.scrollTo(0, 0);
}

function go(v) {
  view = v;
  closeSidebar();
  render();
  window.scrollTo(0, 0);
}

function generateButtons(big = false) {
  const cls = big ? '.big' : '';
  return [
    h(`button.btn.primary${cls}`, { disabled: !!generating, onclick: () => generate('exercises') }, '📝 Gerar exercícios'),
    h(`button.btn${cls}`, { disabled: !!generating, onclick: () => generate('project') }, '🏗️ Gerar projeto'),
  ];
}

// Gera a lista em partes: primeiro os 10 temas, depois 2 exercícios por chamada, em paralelo.
// Assim cada chamada ao servidor termina bem antes do limite de tempo da Vercel.
const PER_CALL = 2;

async function generateExerciseList(level, avoid, topic) {
  setGenProgress('Escolhendo 10 temas novos…');
  const { themes } = await api.generateThemes(level, avoid, topic);
  const chunks = [];
  for (let i = 0; i < themes.length; i += PER_CALL) chunks.push(themes.slice(i, i + PER_CALL));
  let done = 0;
  setGenProgress(`Escrevendo os exercícios (0 de ${themes.length})…`);
  const parts = await Promise.all(
    chunks.map(async (chunk, i) => {
      await new Promise((r) => setTimeout(r, i * 400)); // espaça as chamadas (limite por minuto do plano gratuito)
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const { exercises } = await api.generateExercises(level, chunk, topic);
          done += exercises.length;
          setGenProgress(`Escrevendo os exercícios (${Math.min(done, themes.length)} de ${themes.length})…`);
          return exercises;
        } catch (err) {
          if (attempt === 1) {
            console.warn('Parte da lista falhou:', err);
            return { error: err };
          }
          await new Promise((r) => setTimeout(r, 2500));
        }
      }
    }),
  );
  const exercises = parts.filter(Array.isArray).flat();
  const firstError = parts.find((p) => p && p.error)?.error;
  if (exercises.length < 5) throw firstError || new Error('A IA gerou poucos exercícios.');
  if (firstError) toast(`Gerei ${exercises.length} de ${themes.length} exercícios (${firstError.message}).`, 7000);
  return exercises;
}

let genProgress = '';
function setGenProgress(text) {
  genProgress = text;
  const el = document.getElementById('gen-progress');
  if (el) el.textContent = text;
}

async function generate(type) {
  if (generating) return;
  generating = type;
  genProgress = '';
  view = 'item';
  render();
  try {
    const avoid = store.usedThemes(state, type);
    const sel = currentSel();
    const base = {
      id: store.newId(),
      difficulty,
      createdAt: new Date().toISOString(),
      topic: sel ? { ...choiceOf(sel), label: topicLabel(sel) } : null,
    };
    if (type === 'exercises') {
      const exercises = await generateExerciseList(difficulty, avoid, choiceOf(sel));
      store.pushCurrent(state, {
        ...base,
        type,
        title: `Lista ${LEVEL_LABEL[difficulty]}${sel ? ` · ${shortName(sel)}` : ''} · ${formatDate(base.createdAt)}`,
        exercises: exercises.map((ex, i) => ({ ...ex, id: `ex${i + 1}`, code: '', status: 'pendente' })),
      });
    } else {
      const data = await api.generateProject(difficulty, avoid, choiceOf(sel));
      store.pushCurrent(state, {
        ...base,
        type,
        title: data.project.title,
        project: data.project,
        submission: { mode: data.project.submission, code: '', githubUrl: '' },
        status: 'pendente',
        review: null,
      });
    }
    save();
  } catch (err) {
    toast(`Não foi possível gerar: ${err.message}`, 7000);
    if (!state.current) view = 'home';
  } finally {
    generating = null;
    render();
  }
}

// ---------------------------------------------------------------- Páginas

function renderHome() {
  const page = h(
    'div.hero',
    h('div.page-icon', '🧩'),
    h('h1.page-title', 'Gerador de exercícios C++'),
    h(
      'p.page-sub',
      'Pratique com listas de 10 exercícios e crie projetos para o seu GitHub. Escolha um tema ou deixe variado. O código é compilado e testado automaticamente e depois revisado por IA.',
    ),
    h('div.controls', difficultyPicker(), topicPicker()),
    h('div.controls', { style: 'margin-top:-8px' }, ...generateButtons(true)),
  );
  const sel = currentSel();
  if (sel) page.append(reviewOffer(sel));
  if (state.current) {
    page.append(
      callout(
        '📌',
        'blue',
        'Continuar de onde parou: ',
        h('a', { href: '#', onclick: (e) => (e.preventDefault(), (view = 'item'), render()) }, state.current.title),
      ),
    );
  }
  page.append(
    h(
      'div.cards',
      card('📝', 'Exercícios', '10 desafios variados por lista, sem repetir temas do seu histórico, com diagramas quando ajudam.'),
      card('⚙️', 'Correção automática', 'Seu código é compilado e executado contra casos de teste, de graça e sem chave (Wandbox).'),
      card('🤖', 'Revisão por IA', 'Diz se está certo, sugere melhorias e explica como fazer quando está errado.'),
      card('🏗️', 'Projetos', 'Ideias para o portfólio. Envie o código colado ou o link do repositório no GitHub.'),
      card('🎯', 'Temas', `${TOPIC_COUNT} temas em ${CATEGORIES.length} categorias: OOP, estruturas de dados, grafos, computação gráfica, concorrência e muito mais.`),
      card('📖', 'Revisão diária', 'Não conhece o tema? Uma vez por dia, a IA gera um guia de estudo curto para você revisar antes dos exercícios.'),
    ),
  );
  if (serverStatus && !serverStatus.ai.configured) {
    page.append(
      callout(
        '⚠️',
        'yellow',
        'A chave da IA ainda não foi configurada no servidor. ',
        'Veja o README do repositório.',
      ),
    );
  }
  return page;
}

function card(emoji, title, text) {
  return h('div.card', h('div.emoji', emoji), h('h3', title), h('p', text));
}

/** Callout que oferece a revisão diária do tema selecionado. */
function reviewOffer(sel) {
  const saved = savedGuideFor(choiceOf(sel));
  const used = store.todaysGuide(guides);
  return callout(
    '📖',
    'blue',
    h('strong', `Não conhece "${shortName(sel)}"? `),
    used
      ? 'A revisão de hoje já foi usada. A próxima libera amanhã. '
      : 'Você tem 1 revisão por dia para estudar o tema antes dos exercícios. ',
    h(
      'div.row',
      { style: 'margin-top:8px' },
      reviewButton(choiceOf(sel)),
      saved ? h('button.btn.small', { onclick: () => openGuide(saved.id) }, 'Abrir revisão salva') : null,
    ),
  );
}

function renderGenerating() {
  const what = generating === 'exercises' ? 'Gerando 10 exercícios' : 'Pensando em um projeto';
  return h(
    'div',
    h('div.page-icon', generating === 'exercises' ? '📝' : '🏗️'),
    h('h1.page-title', `${what}…`),
    loading(generating === 'exercises' ? genProgress || 'Começando…' : 'Leva alguns segundos.', 'gen-progress'),
    generating === 'exercises' ? h('p.muted', { style: 'font-size:13px' }, 'Costuma levar de 20 a 40 segundos.') : null,
    ...Array.from({ length: 6 }, (_, i) => h('div.skeleton', { style: `width:${90 - i * 9}%` })),
  );
}

function pageHeader(item, icon, title, sub) {
  return [
    h('div.page-icon', icon),
    h('h1.page-title', title),
    sub ? h('p.page-sub', sub) : null,
    h(
      'dl.props',
      h('dt', 'Dificuldade'),
      h('dd', h('span.tag', LEVEL_LABEL[item.difficulty])),
      ...(item.topic
        ? [
            h('dt', 'Tema'),
            h('dd.row', h('span.tag.blue', item.topic.label), reviewButton(item.topic, true)),
          ]
        : []),
      h('dt', 'Criado em'),
      h('dd', formatDate(item.createdAt)),
      ...(item.type === 'exercises'
        ? [h('dt', 'Progresso'), h('dd', progressBlock(item))]
        : [h('dt', 'Status'), h('dd', projectStatusTag(item))]),
    ),
    item.type === 'exercises'
      ? h('div.row', { style: 'margin:-8px 0 20px' }, h('button.btn', { onclick: () => downloadPdf(item) }, '📄 Baixar PDF'))
      : null,
    h('div.controls', difficultyPicker(), topicPicker(), ...generateButtons()),
    h('p.muted', { style: 'font-size:13px;margin-top:-12px' }, 'Ao gerar de novo, o atual vai para o histórico.'),
    h('hr.divider'),
  ];
}

// ---------------------------------------------------------------- Exercícios

function progressBlock(item) {
  const done = item.exercises.filter((e) => e.status === 'correto').length;
  return h(
    'div',
    { id: 'progress' },
    `${done} de ${item.exercises.length} corretos`,
    h('div.progress', h('div', { style: `width:${(done / item.exercises.length) * 100}%` })),
  );
}

function statusTag(ex) {
  if (busy.has(ex.id)) return h('span.tag.blue', 'corrigindo…');
  const map = {
    correto: ['green', 'correto'],
    parcial: ['yellow', 'parcialmente correto'],
    incorreto: ['red', 'incorreto'],
  };
  const [color, text] = map[ex.status] || ['', 'pendente'];
  return h(`span.tag${color ? `.${color}` : ''}`, text);
}

function codeArea(value, placeholder, oninput) {
  const ta = h('textarea.code', { placeholder, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
  ta.value = value || '';
  let timer;
  ta.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => oninput(ta.value), 400);
  });
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input'));
    }
  });
  return ta;
}

function testsTable(run) {
  return h(
    'table.tests',
    h('thead', h('tr', h('th', '#'), h('th', 'Entrada'), h('th', 'Esperado'), h('th', 'Obtido'), h('th', 'Resultado'))),
    h(
      'tbody',
      run.results.map((r, i) =>
        h(
          'tr',
          h('td', i + 1),
          h('td', h('pre', r.input)),
          h('td', h('pre', r.expected)),
          h('td', h('pre', r.actual), r.stderr ? h('pre', { style: 'color:var(--red)' }, r.stderr) : null),
          h('td', h(`span.tag.${r.passed ? 'green' : 'red'}`, r.status), r.time ? h('div.muted', `${r.time}s`) : null),
        ),
      ),
    ),
  );
}

function exerciseResult(ex) {
  const box = h('div.result');
  if (busy.has(ex.id)) {
    box.append(loading(busy.get(ex.id)));
    return box;
  }
  if (ex.runError) box.append(callout('⚠️', 'yellow', `Testes automáticos não rodaram: ${ex.runError}`));
  if (ex.run) {
    if (ex.run.compileError) {
      box.append(callout('🛑', 'red', h('strong', 'Erro de compilação'), h('pre.plain', ex.run.compileError)));
    } else {
      const all = ex.run.passed === ex.run.total;
      box.append(
        callout(all ? '✅' : '🧪', all ? 'green' : 'red', h('strong', `${ex.run.passed} de ${ex.run.total} testes passaram`)),
        h('details.toggle', { open: !all || undefined }, h('summary', 'Ver casos de teste'), h('div', testsTable(ex.run))),
      );
    }
  }
  if (ex.review) {
    const icon = { correto: '🎉', parcial: '🤔', incorreto: '❌' }[ex.review.verdict];
    box.append(
      h('h3.block-title', '🤖 Revisão da IA'),
      callout(icon, { correto: 'green', parcial: 'yellow', incorreto: 'red' }[ex.review.verdict], ex.review.summary),
      md(ex.review.feedback),
    );
  }
  return box;
}

function renderExercise(item, ex, index) {
  const el = h(
    'section.exercise',
    { id: `ex-${ex.id}` },
    h('div.exercise-head', h('span.exercise-num', `${index + 1}.`), h('h2', ex.title), statusTag(ex)),
    h('div.tags', ex.concept ? h('span.tag', ex.concept) : null, ex.theme ? h('span.tag', ex.theme) : null),
    md(ex.statement),
    ex.diagram ? diagram(ex.diagram) : null,
    ex.inputFormat ? [h('h3.block-title', 'Entrada'), md(ex.inputFormat)] : null,
    ex.outputFormat ? [h('h3.block-title', 'Saída'), md(ex.outputFormat)] : null,
    ex.examples?.length
      ? [
          h('h3.block-title', ex.examples.length > 1 ? 'Exemplos' : 'Exemplo'),
          ex.examples.map((e) =>
            h(
              'div.examples',
              { style: 'margin-bottom:10px' },
              h('div', h('div.label', 'Entrada'), h('pre.plain', e.input)),
              h('div', h('div.label', 'Saída'), h('pre.plain', e.output)),
            ),
          ),
        ]
      : null,
    ex.hint ? h('details.toggle', h('summary', 'Dica'), h('div', md(ex.hint))) : null,
    h('h3.block-title', 'Sua resolução'),
    codeArea(ex.code, '#include <iostream>\n\nint main() {\n    // cole ou escreva sua resolução aqui\n}\n', (v) => {
      ex.code = v;
      save();
    }),
    h(
      'div.submit-row',
      h(
        'button.btn.primary',
        { disabled: busy.has(ex.id), onclick: () => correctExercise(item, ex, index) },
        ex.review || ex.run ? '🔁 Corrigir de novo' : '▶️ Corrigir',
      ),
      h('span.muted', 'Compila, roda os testes e pede a revisão da IA.'),
    ),
    exerciseResult(ex),
  );
  return el;
}

function refreshExercise(item, ex, index) {
  if (state.current !== item || view !== 'item') return;
  $(`ex-${ex.id}`)?.replaceWith(renderExercise(item, ex, index));
  $('progress')?.replaceWith(progressBlock(item));
  renderSidebar();
}

async function correctExercise(item, ex, index) {
  if (!ex.code?.trim()) return toast('Cole sua resolução antes de corrigir.');
  const code = ex.code;
  ex.runError = null;
  let summary = null;

  busy.set(ex.id, 'Compilando e rodando os testes…');
  refreshExercise(item, ex, index);
  try {
    const run = await api.runTests({
      code,
      tests: ex.tests,
      reference: ex.reference,
      validateReference: !ex.testsValidated,
    });
    if (run.correctedTests) {
      ex.tests = run.correctedTests;
      ex.testsValidated = true;
    }
    ex.run = run;
    summary = run;
  } catch (err) {
    ex.run = null;
    ex.runError = err.message;
  }
  save();

  busy.set(ex.id, 'A IA está revisando o seu código…');
  refreshExercise(item, ex, index);
  try {
    const { title, statement, inputFormat, outputFormat, reference } = ex;
    ex.review = await api.reviewExercise({
      exercise: { title, statement, inputFormat, outputFormat, reference },
      code,
      testSummary: summary,
    });
    // Se os testes rodaram, eles decidem o "correto"; a IA complementa.
    let verdict = ex.review.verdict;
    if (summary && (summary.compileError || summary.passed < summary.total) && verdict === 'correto') verdict = 'parcial';
    ex.status = verdict;
  } catch (err) {
    toast(`Revisão da IA falhou: ${err.message}`, 7000);
    if (summary && !summary.compileError) ex.status = summary.passed === summary.total ? 'correto' : 'incorreto';
  } finally {
    busy.delete(ex.id);
    save();
    refreshExercise(item, ex, index);
  }
}

function renderExercises(item) {
  return h(
    'div',
    ...pageHeader(
      item,
      '📝',
      `Lista de exercícios · ${LEVEL_LABEL[item.difficulty]}`,
      'Resolva em C++17, lendo da entrada padrão (cin) e escrevendo na saída padrão (cout).',
    ),
    item.exercises.map((ex, i) => renderExercise(item, ex, i)),
  );
}

// ---------------------------------------------------------------- PDF e backup

const PDF_OPTS_KEY = 'gcpp:pdf-options';

function downloadPdf(item) {
  const dlg = $('pdf-dialog');
  const form = $('pdf-form');
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(PDF_OPTS_KEY)) || {};
  } catch {}
  for (const box of form.querySelectorAll('input[type=checkbox]')) box.checked = saved[box.name] ?? box.name === 'solutions';
  dlg.onclose = async () => {
    if (dlg.returnValue !== 'ok') return;
    const opts = Object.fromEntries([...form.querySelectorAll('input[type=checkbox]')].map((b) => [b.name, b.checked]));
    try {
      localStorage.setItem(PDF_OPTS_KEY, JSON.stringify(opts));
    } catch {}
    try {
      await printList(item, opts);
    } catch (err) {
      toast(`Não foi possível gerar o PDF: ${err.message}`, 7000);
    }
  };
  dlg.showModal();
}

function exportBackup() {
  const data = store.buildBackup(state, guides);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `gerador-cpp-historico-${store.today()}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

async function importBackup(file) {
  try {
    const added = store.mergeBackup(state, guides, JSON.parse(await file.text()));
    save();
    store.saveGuides(guides);
    render();
    toast(
      added.items || added.guides
        ? `Importado: ${added.items} lista(s)/projeto(s) e ${added.guides} revisão(ões). Estão no histórico.`
        : 'Nada novo: tudo deste arquivo já estava aqui.',
      6000,
    );
  } catch (err) {
    toast(err instanceof SyntaxError ? 'Arquivo inválido (não é JSON).' : err.message, 7000);
  }
}

// ---------------------------------------------------------------- Projeto

function projectStatusTag(item) {
  const map = { completo: ['green', 'completo'], parcial: ['yellow', 'parcial'], inicial: ['red', 'inicial'] };
  const [color, text] = map[item.status] || ['', 'pendente'];
  return h(`span.tag${color ? `.${color}` : ''}`, text);
}

function bulletList(items) {
  return h('ul', items.map((t) => h('li', t)));
}

function renderProject(item) {
  const p = item.project;
  const sub = item.submission;
  const isBusy = busy.has(item.id);

  const textPane = codeArea(sub.code, '// Cole aqui o código do projeto (um ou mais arquivos).\n// Dica: separe arquivos com um comentário // ===== arquivo.cpp =====', (v) => {
    sub.code = v;
    save();
  });
  const urlInput = h('input.text', { type: 'url', placeholder: 'https://github.com/usuario/repositorio', value: sub.githubUrl || '' });
  urlInput.addEventListener('change', () => {
    sub.githubUrl = urlInput.value.trim();
    save();
  });
  const panes = { texto: textPane, github: h('div', urlInput, h('p.muted', { style: 'font-size:13px' }, 'O repositório precisa ser público. Leio os arquivos .cpp/.h, CMakeLists e README.')) };
  const paneBox = h('div', panes[sub.mode]);
  const tabs = h(
    'div.tabs',
    { role: 'tablist' },
    [
      ['texto', 'Colar código'],
      ['github', 'Link do GitHub'],
    ].map(([mode, label]) =>
      h('button', {
        role: 'tab',
        text: label,
        'aria-selected': String(sub.mode === mode),
        onclick: (e) => {
          sub.mode = mode;
          save();
          for (const b of tabs.children) b.setAttribute('aria-selected', String(b === e.currentTarget));
          paneBox.replaceChildren(panes[mode]);
        },
      }),
    ),
  );

  const result = h('div.result');
  if (isBusy) result.append(loading(busy.get(item.id)));
  else if (item.review) {
    const r = item.review;
    const color = { completo: 'green', parcial: 'yellow', inicial: 'red' }[r.verdict];
    const icon = { ok: '✅', parcial: '🟡', faltando: '⬜' };
    result.append(
      h('h3.block-title', '🤖 Revisão da IA'),
      callout({ completo: '🎉', parcial: '🤔', inicial: '🌱' }[r.verdict], color, r.summary, h('div.muted', { style: 'font-size:13px' }, `Fonte: ${r.source}`)),
      r.requirements?.length
        ? h(
            'ul.checklist',
            r.requirements.map((q) =>
              h('li', h('span.box', icon[q.status]), h('span', h('strong', q.requirement), q.note ? h('span.muted', ` — ${q.note}`) : null)),
            ),
          )
        : null,
      md(r.feedback),
    );
  }

  return h(
    'div',
    ...pageHeader(item, '🏗️', p.title, p.summary),
    md(p.description),
    p.diagram ? diagram(p.diagram) : null,
    p.requirements.length ? [h('h3.block-title', 'Requisitos'), h('div.md', bulletList(p.requirements))] : null,
    p.stretchGoals.length ? [h('h3.block-title', 'Extras (opcionais)'), h('div.md', bulletList(p.stretchGoals))] : null,
    p.concepts.length ? [h('h3.block-title', 'Conceitos praticados'), h('div.tags', p.concepts.map((c) => h('span.tag', c)))] : null,
    p.structure ? [h('h3.block-title', 'Estrutura sugerida'), md(p.structure)] : null,
    h('hr.divider'),
    h('h3.block-title', 'Enviar para revisão'),
    p.submission === 'github'
      ? h('p.muted', { style: 'font-size:14px' }, 'Sugestão: este projeto tem vários arquivos, então crie um repositório e envie o link.')
      : null,
    tabs,
    paneBox,
    h(
      'div.submit-row',
      h('button.btn.primary', { disabled: isBusy, onclick: () => reviewProject(item) }, item.review ? '🔁 Revisar de novo' : '🤖 Pedir revisão'),
    ),
    result,
  );
}

async function reviewProject(item) {
  const sub = item.submission;
  const payload = { project: item.project };
  if (sub.mode === 'github') {
    if (!sub.githubUrl) return toast('Cole o link do repositório.');
    payload.githubUrl = sub.githubUrl;
  } else {
    if (!sub.code?.trim()) return toast('Cole o código do projeto.');
    payload.code = sub.code;
  }
  busy.set(item.id, sub.mode === 'github' ? 'Lendo o repositório e revisando…' : 'A IA está revisando o seu projeto…');
  render();
  try {
    item.review = await api.reviewProject(payload);
    item.status = item.review.verdict;
  } catch (err) {
    toast(`Revisão falhou: ${err.message}`, 7000);
  } finally {
    busy.delete(item.id);
    save();
    render();
  }
}

// ---------------------------------------------------------------- Temas

const norm = (t) =>
  String(t)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const sameChoice = (a, b) => !!a && !!b && a.categoryId === b.categoryId && (a.topicId || null) === (b.topicId || null);
const savedGuideFor = (choice) => guides.find((g) => sameChoice(g.topic, choice)) || null;

function reviewButton(choice, small = false) {
  const used = !!store.todaysGuide(guides);
  return h(
    `button.btn${small ? '.small' : ''}`,
    {
      class: used ? 'spent' : '',
      title: used ? 'A revisão de hoje já foi usada. Volta amanhã.' : 'Gerar um guia de estudo do tema (1 por dia)',
      onclick: () => startReview(choice),
    },
    '📖 Revisar tema',
  );
}

function topicCard(category, topic) {
  const choice = { categoryId: category.id, topicId: topic.id };
  const selected = sameChoice(topicChoice, choice);
  const saved = savedGuideFor(choice);
  return h(
    'div.topic-card',
    { class: selected ? 'selected' : '' },
    h('h3', topic.name),
    h('p', topic.description),
    h('div.tags', topic.subtopics.map((s) => h('span.tag', s))),
    h(
      'div.row',
      h(
        `button.btn.small${selected ? '' : '.primary'}`,
        { onclick: () => chooseTopic(findTopic(category.id, topic.id), true) },
        selected ? '✓ Escolhido' : 'Escolher',
      ),
      reviewButton(choice, true),
      saved ? h('button.link-btn', { onclick: () => openGuide(saved.id) }, 'ver revisão salva') : null,
    ),
  );
}

function topicSections(filter) {
  const q = norm(filter.trim());
  const sections = [];
  for (const category of CATEGORIES) {
    const catMatch = !q || norm(`${category.name} ${category.description}`).includes(q);
    const topics = catMatch
      ? category.topics
      : category.topics.filter((t) => norm(`${t.name} ${t.description} ${t.subtopics.join(' ')}`).includes(q));
    if (!topics.length) continue;
    const selected = sameChoice(topicChoice, { categoryId: category.id, topicId: null });
    sections.push(
      h(
        'section.topic-cat',
        { id: `cat-${category.id}` },
        h(
          'div.topic-cat-head',
          h('h2', `${category.emoji} ${category.name}`),
          h(
            'button.btn.small',
            {
              title: 'Os exercícios misturam os temas desta categoria',
              onclick: () => chooseTopic(findTopic(category.id), true),
            },
            selected ? '✓ Categoria escolhida' : 'Usar a categoria inteira',
          ),
        ),
        h('p.muted', category.description),
        h('div.topic-grid', topics.map((t) => topicCard(category, t))),
      ),
    );
  }
  return sections.length ? sections : [h('p.muted', 'Nenhum tema encontrado. Tente outra palavra.')];
}

function renderTopics() {
  const list = h('div');
  const fill = () => list.replaceChildren(...topicSections(topicFilter));
  const search = h('input.text', {
    type: 'search',
    placeholder: 'Buscar tema, subtema ou palavra-chave (ex.: ponteiro, Dijkstra, Bézier)…',
    'aria-label': 'Buscar tema',
  });
  search.value = topicFilter;
  search.addEventListener('input', () => {
    topicFilter = search.value;
    fill();
  });
  fill();
  const sel = currentSel();
  const used = store.todaysGuide(guides);
  return h(
    'div',
    h('div.page-icon', '🎯'),
    h('h1.page-title', 'Temas de exercícios'),
    h(
      'p.page-sub',
      `${TOPIC_COUNT} temas em ${CATEGORIES.length} categorias. Escolha um tema para gerar a lista focada nele, ou use a categoria inteira para misturar os temas dela.`,
    ),
    used
      ? callout(
          '✅',
          'green',
          'A revisão de hoje já foi usada (',
          h('a', { href: '#', onclick: (e) => (e.preventDefault(), openGuide(used.id)) }, used.topic?.label || used.title),
          '). A próxima libera amanhã. As revisões salvas podem ser relidas quando quiser.',
        )
      : callout('📖', 'blue', h('strong', 'Revisão diária: '), 'você tem 1 revisão disponível hoje. Clique em "Revisar tema" para gerar um guia de estudo antes de fazer os exercícios.'),
    h(
      'div.controls',
      difficultyPicker(),
      h(
        'button.btn',
        { 'aria-pressed': String(!sel), class: !sel ? 'pressed' : '', onclick: () => chooseTopic(null, true) },
        !sel ? '✓ 🎲 Variado' : '🎲 Variado (sem tema)',
      ),
    ),
    search,
    h('nav.cat-index', CATEGORIES.map((c) => h('a', { href: `#cat-${c.id}`, onclick: (e) => (e.preventDefault(), document.getElementById(`cat-${c.id}`)?.scrollIntoView({ behavior: 'smooth' })) }, `${c.emoji} ${c.name}`))),
    list,
  );
}

// ---------------------------------------------------------------- Revisão do tema

function openGuide(id) {
  guideId = id;
  go('guide');
}

async function startReview(choice) {
  const sel = choice && findTopic(choice.categoryId, choice.topicId);
  if (!sel || generatingGuide) return;
  const used = store.todaysGuide(guides);
  if (used) {
    const saved = savedGuideFor(choice);
    toast(
      saved
        ? 'A revisão de hoje já foi usada. Abri a revisão que você já tinha deste tema.'
        : 'A revisão de hoje já foi usada. Volte amanhã para revisar outro tema.',
      6000,
    );
    if (saved) openGuide(saved.id);
    return;
  }
  if (!confirm(`Usar a revisão de hoje em "${topicLabel(sel)}"?\nVocê tem 1 revisão por dia.`)) return;
  generatingGuide = topicLabel(sel);
  go('guide');
  try {
    const data = await api.studyGuide(choiceOf(sel), difficulty);
    const createdAt = new Date().toISOString();
    const guide = { id: store.newId(), createdAt, day: store.today(), difficulty, topic: data.topic, ...data.guide };
    guides = store.saveGuide(guide);
    guideId = guide.id;
  } catch (err) {
    toast(`Não foi possível gerar a revisão (ela não foi descontada): ${err.message}`, 8000);
    view = 'topics';
  } finally {
    generatingGuide = null;
    render();
  }
}

function renderGuide() {
  if (generatingGuide) {
    return h(
      'div',
      h('div.page-icon', '📖'),
      h('h1.page-title', `Preparando a revisão de ${generatingGuide}…`),
      loading('A IA está escrevendo um guia de estudo curto, com exemplos e perguntas de fixação.'),
      ...Array.from({ length: 6 }, (_, i) => h('div.skeleton', { style: `width:${90 - i * 9}%` })),
    );
  }
  const g = guides.find((x) => x.id === guideId);
  if (!g) {
    view = 'topics';
    return renderTopics();
  }
  const sel = g.topic && findTopic(g.topic.categoryId, g.topic.topicId);
  const useTopic = (type) => {
    if (sel) chooseTopic(sel);
    generate(type);
  };
  return h(
    'div',
    h('div.page-icon', '📖'),
    h('h1.page-title', g.title),
    g.summary ? h('p.page-sub', g.summary) : null,
    h(
      'dl.props',
      h('dt', 'Tema'),
      h('dd', h('span.tag.blue', g.topic?.label || '')),
      h('dt', 'Nível'),
      h('dd', h('span.tag', LEVEL_LABEL[g.difficulty] || '')),
      h('dt', 'Revisado em'),
      h('dd', formatDate(g.createdAt)),
    ),
    sel
      ? h(
          'div.controls',
          difficultyPicker(),
          h('button.btn.primary', { disabled: !!generating, onclick: () => useTopic('exercises') }, '📝 Gerar exercícios deste tema'),
          h('button.btn', { disabled: !!generating, onclick: () => useTopic('project') }, '🏗️ Gerar projeto deste tema'),
        )
      : null,
    h('hr.divider'),
    g.keyPoints?.length
      ? callout('🧠', 'yellow', h('strong', 'Pontos-chave'), h('ul', g.keyPoints.map((k) => h('li', md(k)))))
      : null,
    md(g.body),
    g.diagram ? diagram(g.diagram) : null,
    g.quiz?.length
      ? [
          h('h3.block-title', '✍️ Teste rápido'),
          h('p.muted', { style: 'font-size:14px' }, 'Tente responder antes de abrir.'),
          g.quiz.map((q, i) => h('details.toggle', h('summary', `${i + 1}. ${q.question}`), h('div', md(q.answer)))),
        ]
      : null,
    g.nextSteps?.length ? [h('h3.block-title', '➡️ Próximos passos'), h('div.md', bulletList(g.nextSteps))] : null,
  );
}

// ---------------------------------------------------------------- Render geral

function render() {
  let content;
  let crumb = 'Início';
  if (generating) {
    content = renderGenerating();
    crumb = 'Gerando…';
  } else if (view === 'item' && state.current) {
    const item = state.current;
    content = item.type === 'exercises' ? renderExercises(item) : renderProject(item);
    crumb = item.title;
  } else if (view === 'topics') {
    content = renderTopics();
    crumb = 'Temas';
  } else if (view === 'guide') {
    content = renderGuide();
    crumb = generatingGuide ? 'Gerando revisão…' : `Revisão · ${guides.find((g) => g.id === guideId)?.topic?.label || ''}`;
  } else {
    content = renderHome();
  }
  $('breadcrumb').textContent = crumb;
  $('page').replaceChildren(content);
  renderSidebar();
}

function closeSidebar() {
  $('sidebar').classList.remove('open');
}

// ---------------------------------------------------------------- Início

$('home-link').addEventListener('click', () => {
  view = 'home';
  closeSidebar();
  render();
});
$('topics-link').addEventListener('click', () => go('topics'));
$('open-sidebar').addEventListener('click', () => $('sidebar').classList.add('open'));
$('close-sidebar').addEventListener('click', closeSidebar);
$('theme-toggle').addEventListener('click', () => {
  store.setTheme(store.getTheme() === 'dark' ? 'light' : 'dark');
  if (!generating) render(); // redesenha os diagramas com as cores do tema
});
$('clear-history').addEventListener('click', () => {
  if (!confirm('Apagar todo o histórico salvo neste navegador? A lista/projeto atual continua.')) return;
  state.history = [];
  save();
  render();
});

$('export-backup').addEventListener('click', exportBackup);
$('import-backup').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (file) importBackup(file);
});

onPasswordNeeded(
  () =>
    new Promise((resolve) => {
      const dlg = $('password-dialog');
      const input = $('password-input');
      input.value = '';
      dlg.onclose = () => resolve(dlg.returnValue === 'ok' ? input.value : null);
      dlg.showModal();
    }),
);

render();
api
  .status()
  .then((s) => {
    serverStatus = s;
    render();
  })
  .catch(() => {});
