import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromPolymorphic } from '../polymorphic.js';
import { sectionsField } from '../compose.js';

const def = (name) => ({ type: 'object', title: name, properties: { type: { type: 'string', enum: [name.toLowerCase()] }, text: { type: 'string' } } });
// as the HLS drug model was saved on 2026-11-29: x-polymorphic and one-value enums
const saved = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    sections: {
      type: 'array',
      title: 'Page sections',
      items: { type: 'object', title: 'Section', 'x-polymorphic': { discriminator: 'type', variants: [{ $ref: '#/$defs/stat' }, { $ref: '#/$defs/quote' }] } },
    },
  },
  $defs: { stat: def('Stat'), quote: def('Quote') },
};

test('an x-polymorphic list reads as oneOf, its discriminators as const', () => {
  const read = fromPolymorphic(saved);
  assert.deepEqual(read.properties.sections.items, { title: 'Section', oneOf: [{ $ref: '#/$defs/stat' }, { $ref: '#/$defs/quote' }] });
  assert.deepEqual(read.$defs.stat.properties.type, { type: 'string', const: 'stat' });
  assert.ok(saved.properties.sections.items['x-polymorphic'], 'the stored model is not changed');
});

test('so it gets the compose layout, with its models and their discriminators', () => {
  assert.equal(sectionsField(saved), null, 'not without reading it as oneOf');
  const field = sectionsField(fromPolymorphic(saved));
  assert.deepEqual(field.variants, ['Stat', 'Quote']);
  assert.equal(field.modelOf({ type: 'quote' }).title, 'Quote');
});

test('a model without x-polymorphic is returned as it is', () => {
  const plain = { type: 'object', properties: { a: { type: 'string' } } };
  assert.equal(fromPolymorphic(plain), plain);
  assert.equal(fromPolymorphic(undefined), undefined);
});
