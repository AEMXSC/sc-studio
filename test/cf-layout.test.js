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
import { fieldKind, outlineFields } from '../core/model/fields.js';
import { publishState, versionSpan, when } from '../core/model/versions.js';

test('fields are listed in the model\'s order, with their kind for the icon', () => {
  const schema = {
    required: ['title'],
    properties: {
      title: { type: 'string', title: 'Title' },
      details: { type: 'string', 'x-semantic-type': 'long-text' },
      isi: { $ref: '#/$defs/ref' },
      areas: { type: 'array', 'x-semantic-type': 'tags' },
      sections: { type: 'array', items: {} },
      image: { type: 'string', 'x-semantic-type': 'asset' },
    },
    $defs: { ref: { type: 'string', title: 'Safety information', 'x-semantic-type': 'reference' } },
  };
  assert.deepEqual(outlineFields(schema), [
    {
      key: 'title', label: 'Title', kind: 'text', required: true,
    },
    {
      key: 'details', label: 'details', kind: 'richtext', required: false,
    },
    {
      key: 'isi', label: 'Safety information', kind: 'reference', required: false,
    },
    {
      key: 'areas', label: 'areas', kind: 'tags', required: false,
    },
    {
      key: 'sections', label: 'sections', kind: 'list', required: false,
    },
    {
      key: 'image', label: 'image', kind: 'media', required: false,
    },
  ]);
  assert.equal(fieldKind({ type: 'boolean' }), 'boolean');
  assert.equal(fieldKind({ enum: ['a'] }), 'choice');
  assert.deepEqual(outlineFields(undefined), []);
});

test('status: Published, Previewed or Draft, against the last save', () => {
  const at = (iso) => ({ lastModified: new Date(iso).toUTCString() });
  const saved = Date.parse('2026-11-30T12:00:00Z');
  assert.equal(publishState({ preview: at('2026-11-30T12:05:00Z'), live: at('2026-11-30T12:06:00Z') }, saved).label, 'Published');
  assert.equal(publishState({ preview: at('2026-11-30T12:05:00Z'), live: at('2026-11-01T00:00:00Z') }, saved).label, 'Previewed');
  assert.equal(publishState({ preview: at('2026-11-29T00:00:00Z'), live: at('2026-11-29T00:00:00Z') }, saved).label, 'Draft', 'saved since');
  assert.equal(publishState(null, 0).label, 'Draft');
});

test('the first and last versions, whichever order DA lists them in', () => {
  const span = versionSpan([
    { timestamp: 300, users: [{ email: 'C.Day@x' }] },
    { timestamp: 100, users: [{ email: 'a@x' }] },
    { timestamp: 200, users: [] },
  ]);
  assert.deepEqual(span, { first: { at: 100, by: 'a' }, last: { at: 300, by: 'c.day' } }, 'names as EW shows them');
  assert.equal(versionSpan([]), null);
  assert.equal(when(0), '');
  assert.match(when(Date.parse('2026-11-30T17:24:00Z')), /Nov 30, 2026/);
});
