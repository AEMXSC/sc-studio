import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sectionsField } from '../compose.js';

const landing = JSON.parse(await readFile(new URL('../../sc-hls-prototype/content/schemas/landing-page.schema.json', import.meta.url), 'utf8').catch(() => 'null'));

test('a record with a list of several models gets the compose layout', { skip: !landing && 'no prototype checkout' }, () => {
  const field = sectionsField(landing);
  assert.equal(field.pointer, '/data/sections');
  assert.equal(field.label, 'Page sections');
  assert.deepEqual(field.variants, ['Benefit', 'Stat', 'Quote']);
  assert.equal(field.modelOf({ type: 'stat', value: '38%' }).title, 'Stat');
  assert.equal(field.modelOf({ type: 'nope' }), undefined);
});

test('a record without one keeps the form and preview layout', () => {
  assert.equal(sectionsField({ properties: { title: { type: 'string' }, tags: { type: 'array', items: { type: 'string' } } } }), null);
  assert.equal(sectionsField(undefined), null);
});
