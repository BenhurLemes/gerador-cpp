// Helpers de interface: criação de elementos, Markdown seguro e diagramas Mermaid.

import { marked } from '../vendor/marked.esm.js';
import DOMPurify from '../vendor/purify.es.mjs';

/** h('div.classe', {atributos}, ...filhos) */
export function h(tag, attrs, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) {
    children.unshift(attrs);
    attrs = null;
  }
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className += ` ${v}`;
    else if (k === 'text') el.textContent = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

marked.setOptions({ gfm: true, breaks: false });

/** Markdown vindo da IA → HTML sanitizado. */
export function md(text) {
  const div = h('div.md');
  div.innerHTML = DOMPurify.sanitize(marked.parse(String(text || '')), { USE_PROFILES: { html: true } });
  for (const a of div.querySelectorAll('a')) {
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return div;
}

let mermaidPromise;
let diagramCount = 0;

function loadMermaid() {
  mermaidPromise ||= import('https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.esm.min.mjs').then((m) => m.default);
  return mermaidPromise;
}

/** Desenha um diagrama Mermaid e devolve o SVG (texto). Lança erro se a sintaxe for inválida. */
export async function mermaidSvg(source, dark = document.documentElement.dataset.theme === 'dark') {
  const mermaid = await loadMermaid();
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'neutral', fontFamily: 'inherit' });
  const id = `mmd-${++diagramCount}`;
  try {
    // securityLevel 'strict' já faz o Mermaid sanitizar os rótulos (ele usa o DOMPurify internamente).
    return (await mermaid.render(id, source)).svg;
  } catch (err) {
    document.getElementById(`d${id}`)?.remove();
    throw err;
  }
}

/** Bloco de diagrama: desenha com Mermaid; se falhar, mostra o código. */
export function diagram(source) {
  const box = h('div.diagram', h('div.muted', 'Carregando diagrama…'));
  mermaidSvg(source)
    .then((svg) => {
      box.innerHTML = svg;
    })
    .catch(() => box.replaceChildren(h('pre.plain', source)));
  return box;
}

export function toast(message, ms = 4000) {
  const el = h('div.toast', { role: 'status' }, message);
  document.body.append(el);
  setTimeout(() => el.remove(), ms);
}

export function loading(text, id) {
  return h('div.loading', h('div.spinner'), h('span', { id }, text));
}

export function callout(icon, color, ...content) {
  return h(`div.callout${color ? `.${color}` : ''}`, h('span.callout-icon', icon), h('div', ...content));
}

export const formatDate = (iso) =>
  new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
