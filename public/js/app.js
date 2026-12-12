// Aplicação principal: landing, lista de exercícios, projeto e histórico.

import { api, onPasswordNeeded } from './api.js';
import * as store from './storage.js';
import { h, md, diagram, toast, loading, callout, formatDate } from './render.js';

const LEVELS = [
  ['facil', 'Fácil'],
  ['medio', 'Médio'],
  ['dificil', 'Difícil'],
];
const LEVEL_LABEL = Object.fromEntries(LEVELS);

const state = store.loadState();
let view = state.current ? 'item' : 'home';
let difficulty = localStorage.getItem('gcpp:difficulty') || 'facil';
let generating = null; // 'exercises' | 'project' | null
let serverStatus = null;
const busy = new Map(); // id do exercício/projeto → texto de progresso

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

async function generateExerciseList(level, avoid) {
  setGenProgress('Escolhendo 10 temas novos…');
  const { themes } = await api.generateThemes(level, avoid);
  const chunks = [];
  for (let i = 0; i < themes.length; i += PER_CALL) chunks.push(themes.slice(i, i + PER_CALL));
  let done = 0;
  setGenProgress(`Escrevendo os exercícios (0 de ${themes.length})…`);
  const parts = await Promise.all(
    chunks.map(async (chunk, i) => {
      await new Promise((r) => setTimeout(r, i * 400)); // espaça as chamadas (limite por minuto do plano gratuito)
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const { exercises } = await api.generateExercises(level, chunk);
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
    const base = { id: store.newId(), difficulty, createdAt: new Date().toISOString() };
    if (type === 'exercises') {
      const exercises = await generateExerciseList(difficulty, avoid);
      store.pushCurrent(state, {
        ...base,
        type,
        title: `Lista ${LEVEL_LABEL[difficulty]} · ${formatDate(base.createdAt)}`,
        exercises: exercises.map((ex, i) => ({ ...ex, id: `ex${i + 1}`, code: '', status: 'pendente' })),
      });
    } else {
      const data = await api.generateProject(difficulty, avoid);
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
      'Pratique lógica com listas de 10 exercícios e crie projetos para o seu GitHub. O código é compilado e testado automaticamente e depois revisado por IA.',
    ),
    h('div.controls', difficultyPicker(), ...generateButtons(true)),
  );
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
      h('dt', 'Criado em'),
      h('dd', formatDate(item.createdAt)),
      ...(item.type === 'exercises'
        ? [h('dt', 'Progresso'), h('dd', progressBlock(item))]
        : [h('dt', 'Status'), h('dd', projectStatusTag(item))]),
    ),
    h('div.controls', difficultyPicker(), ...generateButtons()),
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

// ---------------------------------------------------------------- Render geral

function render() {
  renderSidebar();
  let content;
  let crumb = 'Início';
  if (generating) {
    content = renderGenerating();
    crumb = 'Gerando…';
  } else if (view === 'item' && state.current) {
    const item = state.current;
    content = item.type === 'exercises' ? renderExercises(item) : renderProject(item);
    crumb = item.title;
  } else {
    content = renderHome();
  }
  $('breadcrumb').textContent = crumb;
  $('page').replaceChildren(content);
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
