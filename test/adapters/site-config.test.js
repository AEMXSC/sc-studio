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
import { loadSiteConfig } from '../../adapters/site-config.js';
import { createFakeFetch, json, status } from './helpers/fake-fetch.js';

const CONFIG = { channels: { data: [{ label: 'Site', url: 'https://x.example/' }] } };

describe('loadSiteConfig', () => {
  it('reads the site\'s config with the author\'s token', async () => {
    const fake = createFakeFetch([['https://admin.da.live/config/acme/shop', json(CONFIG)]]);
    assert.deepEqual(await loadSiteConfig({ org: 'acme', site: 'shop' }, 'tok', fake.fetch), CONFIG);
    assert.equal(fake.calls[0].opts.headers.Authorization, 'Bearer tok');
  });

  it('reads an org\'s own config from the site-less path', async () => {
    const fake = createFakeFetch([['https://admin.da.live/config/acme/', json(CONFIG)]]);
    assert.deepEqual(await loadSiteConfig({ org: 'acme', site: '' }, 'tok', fake.fetch), CONFIG);
  });

  it('is {} for a site with no config (404) or one the author may not read (403)', async () => {
    const none = createFakeFetch([[/config/, status(404)]]);
    assert.deepEqual(await loadSiteConfig({ org: 'acme', site: 'shop' }, 't', none.fetch), {});
    const denied = createFakeFetch([[/config/, status(403)]]);
    assert.deepEqual(await loadSiteConfig({ org: 'acme', site: '' }, 't', denied.fetch), {});
  });

  it('says so when it can\'t be read (signed out, a server error, offline), not "no channels"', async () => {
    const signedOut = createFakeFetch([[/config/, status(401)]]);
    await assert.rejects(loadSiteConfig({ org: 'acme', site: 'shop' }, 't', signedOut.fetch), /acme\/shop \(401\)/);
    const broken = createFakeFetch([[/config/, status(503)]]);
    await assert.rejects(loadSiteConfig({ org: 'acme', site: 'shop' }, 't', broken.fetch), /\(503\)/);
    const offline = createFakeFetch([[/config/, () => { throw new Error('offline'); }]]);
    await assert.rejects(loadSiteConfig({ org: 'acme', site: 'shop' }, 't', offline.fetch), /\(offline\)/);
  });
});
