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
import { deliveredRecords } from '../../adapters/references.js';
import { DA_SC } from '../../core/routes.js';
import { createFakeFetch, json, status } from './helpers/fake-fetch.js';

test('deliveredRecords: reads a record from delivery on its tier, once per path', async () => {
  const fake = createFakeFetch([
    [`${DA_SC}/preview/acme/offers/alerts/spring%20sale`, json({ metadata: { schemaName: 'alert' }, data: { title: 'Spring' } })],
  ]);
  const read = deliveredRecords({ org: 'acme', site: 'offers' }, 'preview', fake.fetch);
  assert.equal((await read('/alerts/spring sale')).data.title, 'Spring');
  await read('/alerts/spring sale');
  assert.equal(fake.calls.length, 1);
});

test('deliveredRecords: missing, failing or non-path values are null, with no request for a non-path', async () => {
  const fake = createFakeFetch([[/\/down$/, status(500)]]);
  const read = deliveredRecords({ org: 'acme', site: 'offers' }, 'live', fake.fetch);
  assert.equal(await read('/gone'), null);
  assert.equal(await read('/down'), null);
  assert.equal(await read('https://evil.example/x'), null);
  assert.equal(fake.calls.length, 2);
  const offline = deliveredRecords({ org: 'acme', site: 'offers' }, 'live', async () => { throw new Error('offline'); });
  assert.equal(await offline('/x'), null);
});
