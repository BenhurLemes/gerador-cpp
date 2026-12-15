// Lê o tema escolhido pelo usuário ({ categoryId, topicId? }) e valida contra o catálogo.

import { findTopic } from '../../public/js/topics.js';
import { HttpError } from './http.js';

/** Retorna a seleção do catálogo, ou null se nenhum tema foi enviado (modo variado). */
export function readTopic(value, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, 'Escolha um tema.');
    return null;
  }
  const categoryId = typeof value === 'object' ? value.categoryId : null;
  const topicId = typeof value === 'object' ? value.topicId || null : null;
  const sel = typeof categoryId === 'string' ? findTopic(categoryId, topicId) : null;
  if (!sel) throw new HttpError(400, 'Tema desconhecido.');
  return sel;
}
