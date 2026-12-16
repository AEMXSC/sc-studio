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
 * Translates a record into another location field by field, as Contentful and Sanity do: from
 * the model, only the record's text values (core/model/translation-rules.js: its title and text
 * fields) go to Experience Workspace's translation service, in one request where they fit, and
 * come back into a copy of the source record. Field names, choices, references, dates, URLs and
 * images can't change, since they are never sent. The copy is saved through the SDK, as Studio
 * saves any record (adapters/record-repository.js).
 *
 * Early access: Multi-site Management will translate records once it applies the rules
 * (docs/handoff.md).
 */
import { DA_ADMIN, DA_TRANSLATE } from '../core/routes.js';
import { translatableTexts, withTranslations } from '../core/model/translation-rules.js';
import { createRecordRepository } from './record-repository.js';
import { createEngine } from '../tools/deps/da-sc-sdk/dist/index.js';

const MAX_CHUNK = 5000; // characters per request, as EW's Google connector sends them

/** The language code Google takes: the base language, except Chinese, which keeps its script. */
const googleLang = (language) => (/^zh/i.test(language) ? language : language.split('-')[0]);

const escapeHtml = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** One text as the HTML the service translates: rich text as it is, plain text escaped. */
const asHtml = ({ text, rich }, i) => `<div id="t${i}">${rich ? text : escapeHtml(text).replaceAll('\n', '<br>')}</div>`;

/** The texts' HTML in requests of at most MAX_CHUNK characters (a longer text goes alone). */
const batches = (parts) => parts.reduce((out, part) => {
  const last = out[out.length - 1];
  return last && last.length + part.length <= MAX_CHUNK
    ? [...out.slice(0, -1), last + part] : [...out, part];
}, []);

/** Each text translated, in order, read back from the service's HTML. */
async function translateTexts(texts, {
  org, site, from, to, token, request, parseHtml,
}) {
  const translated = await batches(texts.map(asHtml)).reduce(async (done, html) => {
    const acc = await done;
    const body = new FormData();
    body.append('data', html);
    body.append('fromlang', googleLang(from));
    body.append('tolang', googleLang(to));
    const resp = await request(`${DA_TRANSLATE}/translate/google/${org}/${site}`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body,
    });
    if (!resp.ok) throw new Error(`The translation service answered ${resp.status}.`);
    const out = await resp.json();
    if (typeof out?.translated !== 'string') throw new Error('The translation service returned nothing.');
    return acc + out.translated;
  }, Promise.resolve(''));
  const page = parseHtml(`<body>${translated}</body>`);
  return texts.map((t, i) => {
    const el = page.querySelector(`#t${i}`);
    if (!el) throw new Error('The translation service didn\'t return every field.');
    if (t.rich) return { ...t, text: el.innerHTML };
    el.querySelectorAll('br').forEach((br) => br.replaceWith(page.createTextNode('\n')));
    return { ...t, text: el.textContent };
  });
}

const domParse = (html) => new DOMParser().parseFromString(html, 'text/html');

/**
 * Translates the record at `from.path` (a site path, no extension) into `to.path`.
 * @param {object} o
 * @param {{ org: string, site: string }} o.doc
 * @param {{ path: string, language: string }} o.from the source location's record
 * @param {{ path: string, language: string }} o.to the target location's record
 * @param {boolean} [o.overwrite] replace the target's copy (a version of it is saved first);
 *   otherwise a target that has its own copy is refused
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @param {string} o.token the author's IMS token, for the translation service
 * @param {typeof fetch} [o.request] injected for tests
 * @param {(html: string) => Document} [o.parseHtml] injected for tests
 * @returns {Promise<{ ok: true, path: string, invalid: string[] } | { ok: false, error: string }>}
 *   `invalid`: fields of the saved copy that fail the model's rules (a translation too long)
 */
// eslint-disable-next-line import/prefer-default-export
export async function translateRecord({
  doc, from, to, overwrite = false, daFetch, token, request = fetch, parseHtml = domParse,
}) {
  const { org, site } = doc;
  const repo = (path) => createRecordRepository({
    org, site, path, daFetch, token,
  });
  const source = repo(from.path);
  const target = repo(to.path);
  try {
    if (overwrite) {
      if (!await target.createVersion(`Before translating from ${from.path}`)) {
        return { ok: false, error: `Couldn't save a version of ${to.path} first, so it wasn't replaced.` };
      }
    } else if ((await daFetch(`${DA_ADMIN}/source/${org}/${site}${to.path}.html`, { method: 'HEAD' })).ok) {
      return { ok: false, error: `${to.path} already has its own copy.` };
    }
    const original = await source.loadRecord();
    const schema = await source.loadSchema(original?.metadata?.schemaName);
    const texts = translatableTexts(original, schema);
    const translated = texts.length ? await translateTexts(texts, {
      org, site, from: from.language, to: to.language, token, request, parseHtml,
    }) : [];
    const { document, model, validation } = createEngine({
      schema, document: withTranslations(original, translated), onChange() {},
    }).getState();
    const saved = await target.saveRecord(document, model);
    if (!saved.ok) return { ok: false, error: `Couldn't save ${to.path} (${saved.status}).` };
    return { ok: true, path: to.path, invalid: Object.keys(validation?.errors ?? {}) };
  } catch (error) {
    return { ok: false, error: error.message };
  }
}
