// Lê os arquivos de código de um repositório público do GitHub.

import { HttpError } from './http.js';

const CODE_EXT = /\.(cpp|cc|cxx|c|h|hpp|hh|hxx|ipp|tpp|inl)$/i;
const EXTRA_FILES = /(^|\/)(CMakeLists\.txt|Makefile|README(\.md)?|meson\.build|\.clang-format)$/i;
const SKIP_DIRS = /(^|\/)(build|cmake-build[^/]*|out|bin|obj|third_party|thirdparty|vendor|external|extern|deps|\.git|\.vscode|\.idea)\//i;
const MAX_FILES = 40;
const MAX_TOTAL = 150_000;

export function parseGithubUrl(url) {
  const m = String(url)
    .trim()
    .match(/^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([^/]+)(?:\/(.*))?)?\/?$/i);
  if (!m) throw new HttpError(400, 'Link do GitHub inválido. Use https://github.com/usuario/repositorio');
  return { owner: m[1], repo: m[2], ref: m[3] || null, path: (m[4] || '').replace(/\/$/, '') };
}

async function gh(url, raw = false) {
  const headers = { 'user-agent': 'gerador-cpp', accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(url, { headers });
  if (res.status === 404) throw new HttpError(404, 'Repositório não encontrado (ele precisa ser público).');
  if (res.status === 403 || res.status === 429) throw new HttpError(429, 'Limite da API do GitHub atingido. Tente mais tarde.');
  if (!res.ok) throw new HttpError(502, `Erro do GitHub (${res.status}).`);
  return raw ? res.text() : res.json();
}

/** Devolve [{path, content}] com os arquivos relevantes do repositório. */
export async function fetchRepoFiles(url) {
  const { owner, repo, ref, path } = parseGithubUrl(url);
  const api = `https://api.github.com/repos/${owner}/${repo}`;
  const branch = ref || (await gh(api)).default_branch;
  const tree = await gh(`${api}/git/trees/${encodeURIComponent(branch)}?recursive=1`);
  const candidates = (tree.tree || [])
    .filter((n) => n.type === 'blob' && n.size < 60_000)
    .filter((n) => !path || n.path.startsWith(`${path}/`))
    .filter((n) => !SKIP_DIRS.test(`${n.path}`) && (CODE_EXT.test(n.path) || EXTRA_FILES.test(n.path)))
    .sort((a, b) => Number(EXTRA_FILES.test(a.path)) - Number(EXTRA_FILES.test(b.path)) || a.path.localeCompare(b.path))
    .slice(0, MAX_FILES);
  if (!candidates.some((n) => CODE_EXT.test(n.path))) {
    throw new HttpError(422, 'Não encontrei arquivos C++ (.cpp/.h/.hpp) nesse repositório.');
  }
  const files = [];
  let total = 0;
  for (const n of candidates) {
    if (total >= MAX_TOTAL) break;
    const content = await gh(`${api}/contents/${n.path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`, true);
    const slice = content.slice(0, MAX_TOTAL - total);
    total += slice.length;
    files.push({ path: n.path, content: slice });
  }
  return { files, truncated: total >= MAX_TOTAL || candidates.length === MAX_FILES, repo: `${owner}/${repo}@${branch}` };
}
