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
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sectionsField, itemTitle, lockedFields } from '../../../core/model/sections.js';
import { createEngine, validateSchema } from '../../../tools/deps/da-sc-sdk/dist/index.js';
import { dataSchemaOf } from '../../../core/model/metadata-schema.js';

// A page built from sections, from GA schema-editor's own elements: a List of one Group, whose
// Choice `type` names the block; `x-blocks` says which fields each block shows.
const landing = {
  type: 'object',
  title: 'Landing page',
  required: ['title', 'isi'],
  properties: {
    title: { type: 'string', title: 'Title' },
    isi: { type: 'string', title: 'Safety information', 'x-semantic-type': 'reference' },
    sections: {
      type: 'array',
      title: 'Page sections',
      items: {
        type: 'object',
        title: 'Section',
        required: ['type'],
        properties: {
          type: { type: 'string', title: 'Block', enum: ['hero', 'quote', 'gone'] },
          headline: { type: 'string', title: 'Headline' },
          quote: { type: 'string', title: 'Quote' },
          author: { type: 'string', title: 'Author' },
        },
        'x-blocks': {
          key: 'type',
          blocks: [
            { value: 'hero', title: 'Hero', fields: ['headline'] },
            { value: 'quote', title: 'Quote', fields: ['quote', 'author', 'type', 'missing'] },
            { value: 'unlisted', title: 'Not in the Choice', fields: ['headline'] },
          ],
        },
      },
    },
  },
};

test('the SDK accepts a page model: no oneOf, no schema errors', () => {
  const errors = validateSchema({ schema: landing }).schemaIssues.filter((i) => i.severity !== 'warning');
  assert.deepEqual(errors, []);
});

test('a page model gets the page builder: its list, blocks and their fields', () => {
  const field = sectionsField(landing);
  assert.equal(field.key, 'sections');
  assert.equal(field.pointer, '/data/sections');
  assert.equal(field.label, 'Page sections');
  assert.equal(field.blockKey, 'type');
  assert.deepEqual(field.variants, ['Hero', 'Quote'], 'only blocks the Choice offers');
  assert.deepEqual(field.blocks[1].fields, ['quote', 'author'], 'not the Choice itself, not unknown fields');
});

test('an entry is the block its Choice names, with only that block\'s fields', () => {
  const field = sectionsField(landing);
  assert.equal(field.blockOf({ type: 'quote' }).value, 'quote');
  assert.deepEqual(Object.keys(field.modelOf({ type: 'quote' }).properties), ['quote', 'author']);
  assert.equal(field.modelOf({ type: 'quote' }).title, 'Quote');
  assert.equal(field.modelOf({ type: 'nope' }), undefined);
  assert.equal(field.modelOf({}), undefined);
});

test('Layers names an entry by its block, then its first text', () => {
  const field = sectionsField(landing);
  const item = {
    type: 'quote', headline: 'not this block', quote: '<p>Ship it</p>', author: '',
  };
  assert.deepEqual(itemTitle(item, field.modelOf(item)), { model: 'Quote', text: 'Ship it' });
  assert.deepEqual(itemTitle({}, undefined), { model: 'Section', text: '' });
});

test('a required reference is fixed in place on the page', () => {
  assert.deepEqual(lockedFields(landing), [{ key: 'isi', label: 'Safety information' }]);
});

test('a record without blocks keeps the form and preview layout', () => {
  const plainList = { properties: { tags: { type: 'array', items: { type: 'object', properties: { type: { type: 'string' } } } } } };
  assert.equal(sectionsField(plainList), null);
  const unknownKey = structuredClone(landing);
  unknownKey.properties.sections.items['x-blocks'].key = 'kind';
  assert.equal(sectionsField(unknownKey), null);
  assert.equal(sectionsField(undefined), null);
});

test('the SDK edits a page: a new entry takes its block, and only that block is filled in', () => {
  const engine = createEngine({ schema: landing, document: { metadata: { schemaName: 'landing' }, data: { title: 'T', sections: [] } }, onChange() {} });
  engine.addItem('/data/sections');
  engine.setField('/data/sections/0/type', 'quote');
  engine.setField('/data/sections/0/quote', 'Ship it');
  const { document, validation } = engine.getState();
  assert.equal(document.data.sections[0].type, 'quote');
  assert.equal(document.data.sections[0].quote, 'Ship it');
  assert.deepEqual(Object.keys(validation.errors).filter((p) => p.startsWith('/data/sections')), []);
});

// the page model and record engineering tests with (test/fixtures/page-builder, seeded by
// scripts/seed-test-site.mjs): a document schema, as GA schema-editor saves it
const fixture = (path) => JSON.parse(readFileSync(new URL(`../../fixtures/page-builder/${path}`, import.meta.url), 'utf8'));

test('the test site\'s page model: the SDK has no issue with it, and it gets the page builder', () => {
  const schema = fixture('landing-page.schema.json');
  assert.deepEqual(validateSchema({ schema }).schemaIssues, []);
  const field = sectionsField(dataSchemaOf(schema));
  assert.deepEqual(field.variants, ['Hero', 'Stat', 'Quote', 'Call to action']);
});

test('the test site\'s record is valid, and each section is a block', () => {
  const schema = fixture('landing-page.schema.json');
  const record = fixture('records/landing/spring-launch.json');
  const engine = createEngine({ schema, document: record, onChange() {} });
  assert.deepEqual(engine.getState().validation.errors, {});
  const field = sectionsField(dataSchemaOf(schema));
  assert.deepEqual(record.data.sections.map((s) => field.blockOf(s)?.title), ['Hero', 'Stat', 'Quote', 'Call to action']);
});
