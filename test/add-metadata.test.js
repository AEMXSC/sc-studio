import { test } from 'node:test';
import assert from 'node:assert/strict';
import { modelFromHtml, modelToHtml, modelsToChange } from '../scripts/add-metadata.mjs';

test('a model survives the DA page round trip, markup in its text included', () => {
  const model = { title: 'Drug <ISI> & "label"', properties: { a: { type: 'string', pattern: '^[a-z]+$' } } };
  assert.deepEqual(modelFromHtml(modelToHtml(model)), model);
  assert.equal(modelFromHtml('<body>no code</body>'), null);
});

test('models to point at the metadata model: not itself, not ones that name one, only those asked', () => {
  const models = {
    'wknd-trail-alert': { title: 'Alert' },
    'wknd-adventure': { title: 'Adventure' },
    'wknd-metadata': { title: 'Metadata' },
    drug: { title: 'Drug', 'x-governance': 'hls-governance' },
    broken: null,
  };
  assert.deepEqual(modelsToChange(models, 'wknd-metadata'), ['wknd-trail-alert', 'wknd-adventure']);
  assert.deepEqual(modelsToChange(models, 'wknd-metadata', ['wknd-adventure', 'drug']), ['wknd-adventure']);
});
