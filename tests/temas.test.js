import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { temasMarkdown } from '../scripts/gerar-temas.mjs';
import { findTopic } from '../public/js/topics.js';

test('TEMAS.md está em sincronia com o catálogo (rode node scripts/gerar-temas.mjs)', () => {
  assert.equal(readFileSync(new URL('../TEMAS.md', import.meta.url), 'utf8'), temasMarkdown());
});

test('temas de engenharia de software estão no catálogo', () => {
  for (const id of ['requisitos', 'ageis', 'acoplamento', 'legado', 'escalabilidade', 'observabilidade']) {
    assert.ok(findTopic('engenharia', id), id);
  }
  assert.ok(findTopic('redes', 'falhas-parciais'));
  assert.ok(findTopic('seguranca', 'fronteiras'));
});
