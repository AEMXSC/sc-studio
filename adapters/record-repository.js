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
// One record's storage, for core/session/store.js: its source in Experience Workspace (DA
// admin, through the SC SDK's HTML codec), its model, and AEM's admin API for its status,
// Preview and Publish. The only I/O the store does.

import { convertHtmlToJson, convertJsonToHtml } from '../tools/deps/da-sc-sdk/dist/index.js';
import versionApi, { isSourceBus } from './version-api.js';
import { aemAdminUrl } from '../core/model/record-helpers.js';
import { dataSchemaOf } from '../core/model/metadata-schema.js';
import { codeBlockText } from '../core/model/schema-html.js';

const DA_ADMIN = 'https://admin.da.live';

// Models read in the last few seconds, so clicking from record to record on a page doesn't
// fetch the same model each time. Short, so a model just changed in the schema editor shows soon.
const SCHEMA_MS = 30000;
const schemas = new Map(); // org/site/name -> { at, load: Promise }
function cachedSchema(key, load) {
  const hit = schemas.get(key);
  if (hit && Date.now() - hit.at < SCHEMA_MS) return hit.load;
  const entry = { at: Date.now(), load: load() };
  entry.load.catch(() => schemas.delete(key)); // a failed read is retried next time
  schemas.set(key, entry);
  return entry.load;
}

// eslint-disable-next-line import/prefer-default-export
export function createRecordRepository({
  org, site, path, daFetch, token,
}) {
  const read = (route) => daFetch(`${DA_ADMIN}${route}`, { cache: 'no-store' });
  // AEM's admin API (api.aem.live for Source Bus sites) needs the content source token as well
  const admin = async (route, method = 'POST') => daFetch(aemAdminUrl(route, { org, site, path }, await isSourceBus(daFetch, org, site)), {
    method, headers: { 'x-content-source-authorization': `Bearer ${token}` },
  });

  async function readSchema(name) {
    // Helix 6: the standard keeps the model as `{name}.json` on the source bus (Engineering's
    // Schema Editor and SC Model Editor save it there); an older model is a `.html` document
    if (await isSourceBus(daFetch, org, site)) {
      const json = await daFetch(`https://api.aem.live/${org}/sites/${site}/source/.da/forms/schemas/${name}.json`, { cache: 'no-store' }).catch(() => null);
      if (json?.ok) return dataSchemaOf(await json.json());
    }
    const resp = await read(`/source/${org}/${site}/.da/forms/schemas/${name}.html`);
    if (!resp.ok) throw new Error(`Couldn't read the "${name}" schema (${resp.status}).`);
    const code = codeBlockText(await resp.text());
    if (!code.trim()) throw new Error(`The "${name}" schema is empty.`);
    // a model in the Structured Content standard (a document schema) is read as its data schema
    return dataSchemaOf(JSON.parse(code));
  }

  return {
    /** The record ({ metadata, data }); throws, with a message for the author, if it can't. */
    async loadRecord() {
      const resp = await read(`/source/${org}/${site}${path}.html`);
      if (resp.status === 404) throw new Error(`${path} isn't in Experience Workspace yet. Create it in the form editor first.`);
      if (!resp.ok) throw new Error(`Couldn't load the record (${resp.status}).`);
      const { json, error } = convertHtmlToJson({ html: await resp.text() });
      if (error) throw new Error(error);
      return json;
    },

    /** The record's model, as its data schema; a copy, so the engine may keep it. */
    async loadSchema(name) {
      return structuredClone(await cachedSchema(`${org}/${site}/${name}`, () => readSchema(name)));
    },

    /**
     * When Experience Workspace last saved the record (ms), from its list of the record's
     * folder: 0 if the list doesn't have it, null if the list couldn't be read.
     */
    async lastEdited() {
      const folder = path.slice(0, path.lastIndexOf('/'));
      const resp = await read(`/list/${org}/${site}${folder}`);
      if (!resp.ok) return null;
      const name = path.slice(folder.length + 1);
      return (await resp.json()).find((i) => i.name === name && i.ext === 'html')?.lastModified ?? 0;
    },

    /** Saves the record to its source; resolves `{ ok }`. */
    async saveRecord(document, model) {
      const body = new FormData();
      body.append('data', new Blob([convertJsonToHtml({ json: document, model }).html], { type: 'text/html' }));
      const resp = await daFetch(`${DA_ADMIN}/source/${org}/${site}${path}.html`, { method: 'POST', body });
      return { ok: resp.ok, status: resp.status };
    },

    /** AEM's status of the record: `{ ok, status, preview?, live? }`. */
    async status() {
      const resp = await admin('status', 'GET');
      if (!resp.ok) return { ok: false, status: resp.status };
      const { preview, live } = await resp.json();
      return {
        ok: true, status: resp.status, preview, live,
      };
    },

    /** Runs one of AEM's admin routes on the record ('preview' or 'live'): `{ ok, status }`. */
    async run(route) {
      const resp = await admin(route);
      return { ok: resp.ok, status: resp.status };
    },

    /** Saves a version of the record (best effort; DA or the Source Bus). */
    createVersion(label) {
      return versionApi({
        org, site, path, daFetch,
      }).create(label);
    },
  };
}
