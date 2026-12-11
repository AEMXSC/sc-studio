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
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readListing } from '../../adapters/site-files.js';
import { createFakeFetch, json, status } from './helpers/fake-fetch.js';

const SITE = { org: 'acme', site: 'shop' };
const LIST = [{ name: 'spring', ext: 'html', lastModified: 42 }];

describe('readListing', () => {
  it('reads DA\'s list of a folder, never from the browser\'s cache', async () => {
    const fake = createFakeFetch([['https://admin.da.live/list/acme/shop/offers', json(LIST)]]);
    assert.deepEqual(await readListing(fake.fetch, SITE, '/offers'), { ok: true, status: 200, body: LIST });
    assert.equal(fake.calls[0].opts.cache, 'no-store');
  });

  it('reads the Source Bus\'s own listing for a Helix 6 site', async () => {
    const fake = createFakeFetch([['https://api.aem.live/acme/sites/shop/source/offers/', json(LIST)]]);
    const listing = await readListing(fake.fetch, SITE, '/offers', { sourceBus: true });
    assert.equal(listing.ok, true);
    assert.equal(fake.calls.length, 1);
  });

  it('says why it failed, without throwing: a status, or null when offline', async () => {
    const refused = createFakeFetch([[/list/, status(403)]]);
    assert.deepEqual(await readListing(refused.fetch, SITE, '/offers'), { ok: false, status: 403, body: null });
    const offline = createFakeFetch([[/list/, () => { throw new Error('offline'); }]]);
    assert.deepEqual(await readListing(offline.fetch, SITE, '/offers'), { ok: false, status: null, body: null });
  });

  it('is not ok for an answer that isn\'t JSON', async () => {
    const fake = createFakeFetch([[/list/, () => new Response('<html>', { status: 200 })]]);
    assert.deepEqual(await readListing(fake.fetch, SITE, '/offers'), { ok: false, status: 200, body: null });
  });
});
