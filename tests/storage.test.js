import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBackup, mergeBackup } from '../public/js/storage.js';

const list = (id, createdAt) => ({ id, type: 'exercises', createdAt, title: id, exercises: [] });

test('importar backup junta listas e revisões novas sem duplicar nem apagar', () => {
  const state = { version: 1, current: list('b', '2026-12-14T10:00:00Z'), history: [list('a', '2026-12-12T10:00:00Z')] };
  const guides = [{ id: 'g1', createdAt: '2026-12-14T10:00:00Z' }];
  const backup = buildBackup(
    { version: 1, current: list('c', '2026-12-13T10:00:00Z'), history: [list('a', '2026-12-12T10:00:00Z'), { junk: 1 }] },
    [{ id: 'g1' }, { id: 'g2', createdAt: '2026-12-15T10:00:00Z' }],
  );
  const added = mergeBackup(state, guides, JSON.parse(JSON.stringify(backup)));
  assert.deepEqual(added, { items: 1, guides: 1 });
  assert.equal(state.current.id, 'b');
  assert.deepEqual(state.history.map((x) => x.id), ['c', 'a']);
  assert.deepEqual(guides.map((g) => g.id), ['g2', 'g1']);
  // Importar de novo não muda nada.
  assert.deepEqual(mergeBackup(state, guides, backup), { items: 0, guides: 0 });
});

test('importar recusa arquivo que não é backup', () => {
  assert.throws(() => mergeBackup({ current: null, history: [] }, [], { foo: 1 }), /não é um backup/);
});
