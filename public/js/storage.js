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
