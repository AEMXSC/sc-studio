import { test } from 'node:test';
import assert from 'node:assert/strict';
import { changedFields, references, versionRows } from '../record-helpers.js';

test('history rows: newest first, saved versions keep their copy, duplicates collapse', () => {
  const rows = versionRows([
    { timestamp: 100, users: [{ email: 'a@x' }] },
    { timestamp: 300, users: [{ email: 'b@x' }], url: '/versionsource/o/s/v1/f.html', label: 'Published' },
    { timestamp: 300, users: [{ email: 'b@x' }], url: '/versionsource/o/s/v1/f.html', label: 'Published' },
    { timestamp: 200, users: [] },
    { users: [] },
  ]);
  assert.deepEqual(rows.map((r) => [r.at, r.url ? 'saved' : 'edit', r.label, r.by]), [
    [300, 'saved', 'Published', 'b@x'],
    [200, 'edit', '', ''],
    [100, 'edit', '', 'a@x'],
  ]);
  assert.deepEqual(versionRows(null), []);
});

test('compare: only the fields that changed, values as text', () => {
  assert.deepEqual(
    changedFields({ title: 'Fire ban', details: 'Same', tags: ['a'] }, { title: 'Fire ban!!', details: 'Same', tags: ['a', 'b'], extra: 1 }),
    [
      { key: 'title', then: 'Fire ban', now: 'Fire ban!!' },
      { key: 'tags', then: '["a"]', now: '["a","b"]' },
      { key: 'extra', then: '', now: '1' },
    ],
  );
  assert.deepEqual(changedFields({ a: 1 }, { a: 1 }), []);
});

test('references: who uses this record (however deep), what it uses, records only', () => {
  const isi = '/safety-info/corvanta-isi';
  const entries = [
    { path: '/drugs/corvanta', metadata: { schemaName: 'drug' }, data: { name: 'Corvanta', isi } },
    { path: '/landing-pages/heart', metadata: { schemaName: 'landing-page' }, data: { title: 'Heart month', sections: [{ type: 'isi', ref: isi }] } },
    { path: '/drugs/corvanta', metadata: { schemaName: 'drug' }, data: { name: 'older copy', isi } },
    { path: '/.da/forms/schemas/drug', metadata: {}, data: {} },
    { path: '/medication-guides/corvanta', metadata: { schemaName: 'medication-guide' }, data: { title: 'Corvanta guide' } },
    { path: isi, metadata: { schemaName: 'safety-info' }, data: { title: 'Corvanta ISI' } },
  ];
  const { usedBy, uses } = references(entries, isi, { title: 'Corvanta ISI', drug: '/drugs/corvanta', guide: '/medication-guides/corvanta' });
  assert.deepEqual(usedBy, [
    { path: '/drugs/corvanta', name: 'Corvanta', model: 'drug' },
    { path: '/landing-pages/heart', name: 'Heart month', model: 'landing-page' },
  ]);
  assert.deepEqual(uses.map((r) => r.path), ['/drugs/corvanta', '/medication-guides/corvanta']);
});
