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
import { localizedRecords, readLocales, siteLocations } from '../../adapters/locales.js';
import { createFakeFetch, json, status } from './helpers/fake-fetch.js';

const CONFIG = {
  ':names': ['locations'],
  locations: {
    data: [
      { path: '/en', language: 'en', label: 'English' },
      {
        path: '/fr', language: 'fr', label: 'French', source: '/en', missingPages: 'linked', actions: 'translate',
      },
      {
        path: '/de', language: 'de', label: 'German', source: '/en',
      },
      {
        path: '/it', language: 'it', label: 'Italian', source: '/en',
      },
    ],
  },
};
const doc = { org: 'acme', site: `locales-${Math.random().toString(36).slice(2)}`, path: '/en/offers/spring' };
const configAt = (site) => `https://admin.da.live/config/acme/${site}`;

test('siteLocations: the locations sheet, or none when the config has none or fails', async () => {
  const ok = createFakeFetch([[configAt(doc.site), json(CONFIG)]]);
  assert.deepEqual((await siteLocations(doc, 't', ok.fetch)).map((l) => l.path), ['/en', '/fr', '/de', '/it']);
  const down = createFakeFetch([[configAt(doc.site), status(500)]]);
  assert.deepEqual(await siteLocations(doc, 't', down.fetch), []);
});

test('readLocales: each location\'s copy: its own, inherited from the source, or missing', async () => {
  const config = createFakeFetch([[configAt(doc.site), json(CONFIG)]]);
  const da = createFakeFetch([
    [/admin\.hlx\.page\/ping/, status(200)],
    [/\/source\/acme\/.*\/it\/offers\/spring\.html$/, status(200)],
  ]);
  const locales = await readLocales({
    doc, daFetch: da.fetch, token: 't', request: config.fetch,
  });
  assert.deepEqual(locales.map((l) => [l.path, l.state, l.current]), [
    ['/en/offers/spring', 'own', true],
    ['/fr/offers/spring', 'inherited', false],
    ['/de/offers/spring', 'missing', false],
    ['/it/offers/spring', 'own', false],
  ]);
  assert.deepEqual(locales[1].from, { path: '/en/offers/spring', language: 'en' }, 'French translates from English');
  assert.equal(locales[2].from, undefined, 'German doesn\'t translate');
  const none = createFakeFetch([[configAt(doc.site), json({})]]);
  assert.equal(await readLocales({
    doc, daFetch: da.fetch, token: 't', request: none.fetch,
  }), null);
});

test('localizedRecords: the record\'s own location first, then the source, then as stored', async () => {
  const records = { '/en/alerts/storm': { data: { title: 'Storm' } }, '/fr/alerts/storm': { data: { title: 'Tempête' } } };
  const reads = [];
  const recordOf = async (p) => { reads.push(p); return records[p] ?? null; };
  const locations = siteLocations(doc, 't', createFakeFetch([[configAt(doc.site), json(CONFIG)]]).fetch);
  const fromFr = localizedRecords(recordOf, locations, '/fr/offers/spring');
  assert.deepEqual(await fromFr('/en/alerts/storm'), { data: { title: 'Tempête' }, path: '/fr/alerts/storm' });
  const fromDe = localizedRecords(recordOf, locations, '/de/offers/spring');
  assert.deepEqual(await fromDe('/en/alerts/storm'), { data: { title: 'Storm' } }, 'no German copy: the source\'s, at its own path');
  assert.deepEqual(reads, ['/fr/alerts/storm', '/de/alerts/storm', '/en/alerts/storm']);
});
