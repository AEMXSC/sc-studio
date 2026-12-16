/*
 * Copyright 2026 Adobe Systems Incorporated
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { blockName, translationRules } from '../../../core/model/translation-rules.js';

const IMAGE = 'https://headless.adobe.net/schemas/shared/image/versions/1.1.0';
const rulesOf = (rows) => Object.fromEntries([...new Set(rows.map((r) => r.block))]
  .map((b) => [b, rows.filter((r) => r.block === b).map((r) => r.rule)]));

test('blockName: as the SDK names a block', () => {
  assert.equal(blockName('heroImage'), 'heroimage');
  assert.equal(blockName('Call to action'), 'call-to-action');
  assert.equal(blockName('metadata'), 'x-metadata');
});

test('translationRules: metadata, field names and non-text fields are not translated', () => {
  const schema = {
    type: 'object',
    properties: {
      headline: { type: 'string' },
      layout: { type: 'string', enum: ['featured', 'card'] },
      alert: { type: 'string', 'x-reference': { schemas: ['alert'] } },
      starts: { type: 'string', format: 'date' },
      url: { type: 'string', pattern: '^https://' },
      perks: { type: 'array', items: { type: 'string' } },
      image: { $ref: IMAGE },
      cta: { type: 'object', properties: { label: { type: 'string' }, href: { type: 'string', format: 'uri' } } },
      sections: { type: 'array', items: { type: 'object', properties: { kind: { type: 'string', enum: ['a'] }, text: { type: 'string' } } } },
    },
  };
  assert.deepEqual(rulesOf(translationRules('offer', schema)), {
    'da-form': ['do not translate'],
    offer: ['dnt col 1', 'dnt col 2 if col 1 equals "layout", "alert", "starts", "url", "image", "cta", "sections"'],
    image: ['dnt col 1', 'dnt col 2 if col 1 equals "src"'],
    cta: ['dnt col 1', 'dnt col 2 if col 1 equals "href"'],
    sections: ['dnt col 1', 'dnt col 2 if col 1 equals "kind"'],
  });
});

test('translationRules: when the model marks fields x-translatable, only those translate', () => {
  const schema = {
    type: 'object',
    properties: {
      headline: { type: 'string', 'x-translatable': true },
      code: { type: 'string' },
      image: { $ref: IMAGE },
    },
  };
  const rules = rulesOf(translationRules('promo', schema));
  assert.deepEqual(rules.promo, ['dnt col 1', 'dnt col 2 if col 1 equals "code", "image"']);
  assert.deepEqual(rules.image, ['dnt col 1', 'dnt col 2 if col 1 equals "src", "alt"']);
});

test('translationRules: components in $defs are followed, and one inside itself stops', () => {
  const schema = {
    type: 'object',
    properties: { author: { $ref: '#/$defs/Person' } },
    $defs: {
      Person: {
        type: 'object',
        properties: { name: { type: 'string' }, role: { type: 'string', enum: ['x'] }, mentor: { $ref: '#/$defs/Person' } },
      },
    },
  };
  const rules = rulesOf(translationRules('post', schema));
  assert.deepEqual(rules.post, ['dnt col 1', 'dnt col 2 if col 1 equals "author"']);
  assert.deepEqual(rules.author, ['dnt col 1', 'dnt col 2 if col 1 equals "role", "mentor"']);
});

test('translationRules: a model with only text fields marks only the field names', () => {
  assert.deepEqual(translationRules('note', { type: 'object', properties: { body: { type: 'string' } } }), [
    { block: 'da-form', rule: 'do not translate' },
    { block: 'note', rule: 'dnt col 1' },
  ]);
});

test('translationMismatch: text may change; the model and fields may not', async () => {
  const { translationMismatch } = await import('../../../core/model/translation-rules.js');
  const en = {
    metadata: { schemaName: 'offer' },
    data: {
      headline: 'Spring', layout: 'card', cta: { label: 'Book' }, perks: ['A'],
    },
  };
  const fr = {
    metadata: { schemaName: 'offer' },
    data: {
      headline: 'Printemps', layout: 'card', cta: { label: 'Réserver' }, perks: ['B'],
    },
  };
  assert.equal(translationMismatch(en, fr), null);
  assert.match(translationMismatch(en, { ...fr, metadata: { schemaName: 'offre' } }), /model name/);
  assert.match(translationMismatch(en, { ...fr, data: {} }), /fields/);
  assert.match(translationMismatch(en, { ...fr, data: { ...fr.data, cta: { libellé: 'Réserver' } } }), /fields/);
});
