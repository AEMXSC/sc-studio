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
import { createEngine } from '@adobe/da-sc-sdk';
import { outlineTree, rowFor, rowPointers } from '../../../core/model/outline.js';

const schema = {
  type: 'object',
  title: 'Page',
  properties: {
    headline: { type: 'string', title: 'Headline' },
    tags: { type: 'array', title: 'Tags', items: { type: 'string', title: 'Tag' } },
    sections: {
      type: 'array',
      title: 'Sections',
      items: { type: 'object', title: 'Section', properties: { heading: { type: 'string', title: 'Heading' } } },
    },
  },
};
const data = { headline: 'Hi', tags: ['a', 'b'], sections: [{ heading: 'One' }, { heading: 'Two' }] };
const { model } = createEngine({ schema, document: { metadata: { schemaName: 'page' }, data } }).getState();

const flat = (node, depth = 0) => [`${'  '.repeat(depth)}${node.label}`, ...node.children.flatMap((c) => flat(c, depth + 1))];

test('outlineTree: every field, and a list\'s group entries as #n (as the SDK engine models them)', () => {
  assert.deepEqual(flat(outlineTree(model.root)).slice(1), [
    '  Headline',
    '  Tags',
    '  Sections',
    '    #1 Section',
    '      Heading',
    '    #2 Section',
    '      Heading',
  ]);
});

test('rowFor: a pointer\'s own row, or its nearest ancestor\'s; none outside the record', () => {
  const rows = rowPointers(outlineTree(model.root));
  assert.equal(rowFor('/data/sections/1/heading', rows), '/data/sections/1/heading');
  assert.equal(rowFor('/data/tags/1', rows), '/data/tags', 'an entry of a text list is its list');
  assert.equal(rowFor('/metadata/title', rows), null);
  assert.equal(rowFor(undefined, rows), null);
});
