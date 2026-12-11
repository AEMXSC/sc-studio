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
import { annotatedFields } from '../../../core/model/annotations.js';

const kinds = (schema) => annotatedFields(schema).map((f) => [f.key, f.kind]);

test('annotatedFields: a reference and tags by their own keys, as SC Model Editor saves them', () => {
  const schema = {
    type: 'object',
    properties: {
      isi: { type: 'string', 'x-reference': { schemas: ['safety-info'] } },
      areas: { type: 'array', 'x-taxonomy': { category: 'area' }, items: { type: 'string' } },
    },
  };
  assert.deepEqual(kinds(schema), [['isi', 'reference'], ['areas', 'tags']]);
  assert.equal(annotatedFields(schema)[1].category, 'area');
});

test('annotatedFields: older schemas with x-semantic-type still read', () => {
  const schema = {
    type: 'object',
    properties: {
      isi: { type: 'string', 'x-semantic-type': 'reference' },
      areas: { type: 'array', 'x-semantic-type': 'tags', items: { type: 'string' } },
    },
  };
  assert.deepEqual(kinds(schema), [['isi', 'reference'], ['areas', 'tags']]);
});
