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
import { createDaApi } from '../../../../../tools/apps/model-editor/adapters/da-api.js';
import { createDaSource } from '../../../../../tools/apps/model-editor/adapters/da-source.js';
import { createSchemaRepository } from '../../../../../tools/apps/model-editor/adapters/schemas.js';
import { schemaJson, wrapSchemaHtml } from '../../../../../tools/apps/model-editor/core/codeblock.js';
import { createFakeSdk, json, status } from './helpers/fake-sdk.js';

const text = (body) => () => new Response(body, { headers: { 'Content-Type': 'text/html' } });

const DA = 'https://admin.da.live';
const BUS = 'https://api.aem.live/acme/sites/web';
const SCHEMAS = '/acme/web/.da/forms/schemas';
const SITE = { org: 'acme', site: 'web' };
const ARTICLE = { type: 'object', title: 'Article', properties: {} };

function setup(options) {
  const fake = createFakeSdk(options);
  return { ...fake, repository: createSchemaRepository(createDaSource(createDaApi(fake.sdk))) };
}

describe('createSchemaRepository', () => {
  it('lists the schema documents of a site', async () => {
    const { repository } = setup({
      routes: {
        [`GET ${DA}/list${SCHEMAS}`]: json([
          {
            name: 'article', ext: 'html', path: `${SCHEMAS}/article.html`, lastModified: 5,
          },
          { name: 'notes', ext: 'json', path: `${SCHEMAS}/notes.json` },
          { name: 'drafts', path: `${SCHEMAS}/drafts` },
        ], { headers: { 'x-da-child-actions': `${SCHEMAS}=read,write` } }),
      },
    });
    assert.deepEqual(await repository.list(SITE), {
      items: [{ name: 'article', lastModified: 5 }], permissions: ['read', 'write'],
    });
  });

  it('lists a site without a schemas folder as empty, and fails on other errors', async () => {
    const withContent = setup({
      routes: { [`GET ${DA}/list/acme/web`]: json([{ name: 'index', ext: 'html', path: '/acme/web/index.html' }]) },
    });
    assert.deepEqual(await withContent.repository.list(SITE), { items: [] });
    const { repository } = setup({ routes: { [`GET ${DA}/list${SCHEMAS}`]: status(403) } });
    assert.deepEqual(await repository.list(SITE), { error: 'Request failed.', status: 403 });
  });

  it('flags a site that has no content at all as missing', async () => {
    assert.deepEqual(await setup().repository.list(SITE), { items: [], siteMissing: true });
    const empty = setup({ routes: { [`GET ${DA}/list/acme/web`]: json([]) } });
    assert.deepEqual(await empty.repository.list(SITE), { items: [], siteMissing: true });
    const emptyFolder = setup({ routes: { [`GET ${DA}/list${SCHEMAS}`]: json([]) } });
    assert.deepEqual(await emptyFolder.repository.list(SITE), { items: [], siteMissing: true });
  });

  it('reads a schema out of its document', async () => {
    const { repository } = setup({
      routes: { [`GET ${DA}/source${SCHEMAS}/article.html`]: () => new Response(wrapSchemaHtml(ARTICLE)) },
    });
    const { json: read } = await repository.read({ ...SITE, name: 'article' });
    assert.deepEqual(read, ARTICLE);
    assert.deepEqual(await repository.read({ ...SITE, name: 'gone' }), { error: 'Not found', status: 404 });
  });

  it('saves a schema on a Helix 6 site as the standard does: the document schema, as .json on the source bus', async () => {
    const { repository, requests } = setup({
      hlx6: true,
      routes: { [`POST ${BUS}/source/.da/forms/schemas/article.json`]: status(201) },
    });
    assert.deepEqual(await repository.save({ ...SITE, name: 'article', json: ARTICLE }), { ok: true });
    const sent = requests().find((r) => r.opts?.method === 'POST');
    assert.equal(sent.opts.headers['Content-Type'], 'application/json');
    const stored = JSON.parse(sent.opts.body);
    assert.deepEqual(Object.keys(stored.properties), ['metadata', 'data']);
    assert.equal(stored.properties.metadata.$ref, 'https://headless.adobe.net/schemas/shared/metadata/versions/1.0.0');
  });

  it('reads a Helix 6 schema from its .json where the folder has one, else its .html document, without probing', async () => {
    const stored = JSON.parse(schemaJson(ARTICLE));
    const { repository, requests } = setup({
      hlx6: true,
      routes: {
        [`GET ${BUS}/source/.da/forms/schemas/`]: json([
          { name: 'article.json', 'content-type': 'application/json' },
          { name: 'older.html', 'content-type': 'text/html' },
        ]),
        [`GET ${BUS}/source/.da/forms/schemas/article.json`]: json(stored),
        [`GET ${BUS}/source/.da/forms/schemas/older.html`]: text(wrapSchemaHtml(ARTICLE)),
      },
    });
    assert.deepEqual((await repository.read({ ...SITE, name: 'article' })).json, ARTICLE);
    assert.deepEqual((await repository.read({ ...SITE, name: 'older' })).json, ARTICLE);
    const urls = requests().map((r) => r.url);
    assert.equal(urls.some((u) => u.endsWith('/older.json')), false, 'a model without a .json is not probed');
    assert.equal(urls.filter((u) => u.endsWith('/schemas/')).length, 1, 'the folder is listed once');
  });

  it('removes a schema document', async () => {
    const { repository } = setup({
      routes: { [`DELETE ${DA}/source${SCHEMAS}/article.html`]: status(204) },
    });
    assert.deepEqual(await repository.remove({ ...SITE, name: 'article' }), { ok: true });
  });
});
