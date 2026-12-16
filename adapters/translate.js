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
/*
 * Translates a record into another location, the way Experience Workspace's translation app
 * translates a page, with its own parts loaded from da.live: its do-not-translate module marks
 * what mustn't change (the site's `.da/translate.json` rules plus the model's, from
 * core/model/translation-rules.js), its splitter keeps each request under Google's size, and its
 * translation service translates. The copy is saved only if it still matches the source record.
 *
 * Early access: Multi-site Management will do this once it applies the rules (docs/handoff.md).
 */
import { DA_ADMIN, DA_TRANSLATE, EW_LOC } from '../core/routes.js';
import { translationMismatch, translationRules } from '../core/model/translation-rules.js';
import { convertHtmlToJson } from '../tools/deps/da-sc-sdk/dist/index.js';

const MAX_CHUNK = 5000; // as EW's Google connector sends it

/** The language code Google takes: the base language, except Chinese, which keeps its script. */
const googleLang = (language) => (/^zh/i.test(language) ? language : language.split('-')[0]);

/** The site's translation config with the model's rules added to its `custom-doc-rules`. */
async function translateConfig(daFetch, { org, site }, rows) {
  const resp = await daFetch(`${DA_ADMIN}/source/${org}/${site}/.da/translate.json`, { cache: 'no-store' });
  const config = resp.ok ? await resp.json().catch(() => ({})) : {};
  const own = config?.['custom-doc-rules']?.data ?? [];
  return { ...config, 'custom-doc-rules': { data: [...own, ...rows] } };
}

/** The HTML translated chunk by chunk through EW's translation service. */
async function translateHtml(html, {
  site, token, to, split,
}, request) {
  const chunks = html.length > MAX_CHUNK ? split.splitHtml(html, MAX_CHUNK) : [html];
  const parts = await chunks.reduce(async (done, chunk) => {
    const acc = await done;
    const body = new FormData();
    body.append('data', chunk);
    body.append('fromlang', site.from);
    body.append('tolang', googleLang(to));
    const resp = await request(`${DA_TRANSLATE}/translate/google/${site.org}/${site.site}`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body,
    });
    if (!resp.ok) throw new Error(`The translation service answered ${resp.status}.`);
    const { translated } = await resp.json();
    if (typeof translated !== 'string') throw new Error('The translation service returned nothing.');
    return [...acc, translated];
  }, Promise.resolve([]));
  const joined = parts.join('');
  return chunks.length > 1 ? split.rejoinHtml(joined) : joined;
}

/**
 * Translates the record at `from.path` (a site path, no extension) into `to.path`.
 * @param {object} o
 * @param {{ org: string, site: string }} o.doc
 * @param {{ path: string, language: string }} o.from the source location's record
 * @param {{ path: string, language: string }} o.to the target location's record, not yet created
 * @param {(name: string) => Promise<object>} o.schemaOf the model's data schema
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @param {string} o.token the author's IMS token, for the translation service
 * @param {typeof fetch} [o.request] injected for tests
 * @param {(url: string) => Promise<object>} [o.importModule] injected for tests
 * @returns {Promise<{ ok: true, path: string } | { ok: false, error: string }>}
 */
// eslint-disable-next-line import/prefer-default-export
export async function translateRecord({
  doc, from, to, schemaOf, daFetch, token, request = fetch, importModule = (u) => import(u),
}) {
  const { org, site } = doc;
  const source = (p) => `${DA_ADMIN}/source/${org}/${site}${p}.html`;
  try {
    if ((await daFetch(source(to.path), { method: 'HEAD' })).ok) {
      return { ok: false, error: `${to.path} already has its own copy.` };
    }
    const read = await daFetch(source(from.path), { cache: 'no-store' });
    if (!read.ok) return { ok: false, error: `Couldn't read ${from.path} (${read.status}).` };
    const html = await read.text();
    const original = convertHtmlToJson({ html }).json;
    const name = original?.metadata?.schemaName;
    const rules = translationRules(name, await schemaOf(name));
    const config = await translateConfig(daFetch, doc, rules);
    const [dnt, split] = await Promise.all([
      importModule(`${EW_LOC}/dnt/dnt.js`), importModule(`${EW_LOC}/connectors/google/splitHtml.js`),
    ]);
    const marked = await dnt.addDnt(html, config, { fileType: 'html' });
    const translated = await translateHtml(marked, {
      site: { org, site, from: googleLang(from.language) }, token, to: to.language, split,
    }, request);
    const result = await dnt.removeDnt({ org, site, html: translated });
    const mismatch = translationMismatch(original, convertHtmlToJson({ html: result }).json);
    if (mismatch) return { ok: false, error: `Not saved: ${mismatch}.` };
    const body = new FormData();
    body.append('data', new Blob([result], { type: 'text/html' }));
    const saved = await daFetch(source(to.path), { method: 'POST', body });
    return saved.ok ? { ok: true, path: to.path } : { ok: false, error: `Couldn't save ${to.path} (${saved.status}).` };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}
