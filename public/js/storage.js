// Histórico e preferências salvos só no navegador (localStorage).

const KEY = 'gcpp:state';
const THEME_KEY = 'gcpp:theme';
const PASS_KEY = 'gcpp:password';

const empty = () => ({ version: 1, current: null, history: [] });

export function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && typeof s === 'object' && Array.isArray(s.history)) return s;
  } catch {}
  return empty();
}

/** Salva; se o navegador estiver sem espaço, remove os itens mais antigos do histórico. */
export function saveState(state) {
  for (;;) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      if (!state.history.length) {
        console.error('Não foi possível salvar no navegador:', err);
        return false;
      }
      state.history.pop();
    }
  }
}

/** Coloca um novo item como atual; o anterior vai para o topo do histórico. */
export function pushCurrent(state, item) {
  if (state.current) state.history.unshift(state.current);
  state.current = item;
}

/** Reabre um item do histórico: ele vira o atual e o atual volta para o histórico. */
export function reopen(state, id) {
  const idx = state.history.findIndex((h) => h.id === id);
  if (idx < 0) return;
  const [item] = state.history.splice(idx, 1);
  if (state.current) state.history.unshift(state.current);
  state.current = item;
}

/** Temas já usados (para a IA não repetir). */
export function usedThemes(state, type) {
  const all = [state.current, ...state.history].filter((x) => x && x.type === type);
  const out = [];
  for (const item of all) {
    if (type === 'exercises') {
      for (const ex of item.exercises || []) out.push([ex.theme, ex.title].filter(Boolean).join(' — '));
    } else if (item.project) {
      out.push([item.project.theme, item.project.title].filter(Boolean).join(' — '));
    }
  }
  return out.slice(0, 150);
}

export const getTheme = () => document.documentElement.dataset.theme || 'light';
export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {}
}

export const getPassword = () => localStorage.getItem(PASS_KEY) || '';
export const setPassword = (p) => (p ? localStorage.setItem(PASS_KEY, p) : localStorage.removeItem(PASS_KEY));

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

// ---------------------------------------------------------------- Tema escolhido e revisões

const TOPIC_KEY = 'gcpp:topic';
const GUIDES_KEY = 'gcpp:guides';
const MAX_GUIDES = 60;

/** Tema escolhido: { categoryId, topicId } ou null (variado). */
export function getTopicChoice() {
  try {
    const t = JSON.parse(localStorage.getItem(TOPIC_KEY));
    if (t && typeof t.categoryId === 'string') return { categoryId: t.categoryId, topicId: t.topicId || null };
  } catch {}
  return null;
}
export function setTopicChoice(choice) {
  if (choice) localStorage.setItem(TOPIC_KEY, JSON.stringify(choice));
  else localStorage.removeItem(TOPIC_KEY);
}

/** Data local no formato AAAA-MM-DD (o limite diário vira à meia-noite do usuário). */
export function today(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Revisões salvas, da mais nova para a mais antiga. */
export function loadGuides() {
  try {
    const g = JSON.parse(localStorage.getItem(GUIDES_KEY));
    if (Array.isArray(g)) return g;
  } catch {}
  return [];
}

export function saveGuide(guide) {
  const list = [guide, ...loadGuides().filter((g) => g.id !== guide.id)].slice(0, MAX_GUIDES);
  for (;;) {
    try {
      localStorage.setItem(GUIDES_KEY, JSON.stringify(list));
      return list;
    } catch (err) {
      if (list.length <= 1) {
        console.error('Não foi possível salvar a revisão:', err);
        return list;
      }
      list.pop();
    }
  }
}

/** Revisão já feita hoje (só uma por dia), ou null. */
export const todaysGuide = (guides = loadGuides()) => guides.find((g) => g.day === today()) || null;

export function saveGuides(list) {
  try {
    localStorage.setItem(GUIDES_KEY, JSON.stringify(list.slice(0, MAX_GUIDES)));
  } catch (err) {
    console.error('Não foi possível salvar as revisões:', err);
  }
}

// ---------------------------------------------------------------- Backup (exportar / importar)

const BACKUP_APP = 'gerador-cpp';

/** Tudo o que fica salvo neste navegador, num objeto que vira um arquivo .json. */
export function buildBackup(state, guides) {
  return { app: BACKUP_APP, version: 1, exportedAt: new Date().toISOString(), state, guides };
}

const isItem = (x) => x && typeof x === 'object' && typeof x.id === 'string' && (x.type === 'exercises' || x.type === 'project');

/**
 * Junta um backup ao que já está salvo, sem apagar nada: listas, projetos e revisões
 * que ainda não existem (pelo id) entram no histórico, do mais novo para o mais antigo.
 * Devolve { items, guides } com quantos foram adicionados. Lança erro se o arquivo não for um backup.
 */
export function mergeBackup(state, guides, backup) {
  if (!backup || backup.app !== BACKUP_APP || !backup.state || !Array.isArray(backup.state.history)) {
    throw new Error('Este arquivo não é um backup do Gerador C++.');
  }
  const have = new Set([state.current, ...state.history].filter(Boolean).map((x) => x.id));
  const incoming = [backup.state.current, ...backup.state.history].filter((x) => isItem(x) && !have.has(x.id) && have.add(x.id));
  state.history = [...state.history, ...incoming].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

  const haveGuides = new Set(guides.map((g) => g.id));
  const newGuides = (Array.isArray(backup.guides) ? backup.guides : []).filter(
    (g) => g && typeof g.id === 'string' && !haveGuides.has(g.id) && haveGuides.add(g.id),
  );
  guides.push(...newGuides);
  guides.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return { items: incoming.length, guides: newGuides.length };
}
