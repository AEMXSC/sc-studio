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
import { translateRecord } from '../../adapters/translate.js';
import { createEngine, convertJsonToHtml } from '../../tools/deps/da-sc-sdk/dist/index.js';
import { DA_TRANSLATE } from '../../core/routes.js';
import { createFakeFetch, json, status } from './helpers/fake-fetch.js';

const SCHEMA = {
  type: 'object',
  properties: { headline: { type: 'string' }, layout: { type: 'string', enum: ['card', 'featured'] } },
};
const st = createEngine({
  schema: SCHEMA,
  document: { metadata: { schemaName: 'offer', title: 'Spring' }, data: { headline: 'Spring sale', layout: 'card' } },
  onChange() {},
}).getState();
const RECORD = convertJsonToHtml({ json: st.document, model: st.model }).html;
const SRC = 'https://admin.da.live/source/acme/site';

// EW's modules, as stand-ins: no marks to add or remove, and no splitting below the limit
const ewModules = async (url) => (url.endsWith('dnt.js')
  ? { addDnt: async (h) => h, removeDnt: async ({ html }) => html }
  : { splitHtml: (h) => [h], rejoinHtml: (h) => h });

const base = (daFetch, request) => ({
  doc: { org: 'acme', site: 'site' },
  from: { path: '/en/offers/spring', language: 'en' },
  to: { path: '/fr/offers/spring', language: 'fr-CA' },
  schemaOf: async () => SCHEMA,
  daFetch,
  token: 't',
  request,
  importModule: ewModules,
});

test('translateRecord: translates through EW\'s service and saves the copy when it matches the source', async () => {
  const da = createFakeFetch([
    [`${SRC}/fr/offers/spring.html`, (url, opts) => new Response(null, { status: opts.method === 'POST' ? 201 : 404 })],
    [`${SRC}/en/offers/spring.html`, new Response(RECORD)],
    [`${SRC}/.da/translate.json`, status(404)],
  ]);
  const sent = [];
  const translate = async (url, opts) => {
    sent.push({ url, tolang: opts.body.get('tolang'), fromlang: opts.body.get('fromlang') });
    return json({ translated: opts.body.get('data').replace('Spring sale', 'Soldes de printemps') });
  };
  const out = await translateRecord(base(da.fetch, translate));
  assert.deepEqual(out, { ok: true, path: '/fr/offers/spring' });
  assert.deepEqual(sent, [{ url: `${DA_TRANSLATE}/translate/google/acme/site`, tolang: 'fr', fromlang: 'en' }]);
  const saved = da.calls.find((c) => c.opts.method === 'POST');
  assert.match(await saved.opts.body.get('data').text(), /Soldes de printemps/);
});

test('translateRecord: a copy whose fields changed is not saved', async () => {
  const da = createFakeFetch([
    [`${SRC}/fr/offers/spring.html`, status(404)],
    [`${SRC}/en/offers/spring.html`, new Response(RECORD)],
    [`${SRC}/.da/translate.json`, status(404)],
  ]);
  const breaking = async (url, opts) => json({ translated: opts.body.get('data').replace('<h3>headline</h3>', '<h3>titre</h3>') });
  const out = await translateRecord(base(da.fetch, breaking));
  assert.equal(out.ok, false);
  assert.match(out.error, /fields/);
  assert.equal(da.calls.some((c) => c.opts.method === 'POST'), false);
});

test('translateRecord: never overwrites a location that has its own copy; service errors are reported', async () => {
  const has = createFakeFetch([[`${SRC}/fr/offers/spring.html`, status(200)]]);
  assert.match((await translateRecord(base(has.fetch, async () => json({})))).error, /already has its own copy/);
  const da = createFakeFetch([
    [`${SRC}/fr/offers/spring.html`, status(404)],
    [`${SRC}/en/offers/spring.html`, new Response(RECORD)],
  ]);
  const unavailable = async () => new Response(null, { status: 503 });
  const down = await translateRecord(base(da.fetch, unavailable));
  assert.match(down.error, /503/);
});
