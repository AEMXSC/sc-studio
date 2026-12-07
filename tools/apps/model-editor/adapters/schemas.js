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
import {
  parseSchemaJson, schemaJson, schemaJsonPath, schemaPath, schemasFolder, unwrapSchemaHtml, wrapSchemaHtml,
} from '../core/codeblock.js';

const NOT_FOUND = 404;

/** The core's schema repository: one document per schema in the site's `.da/forms/schemas`. */
// eslint-disable-next-line import/prefer-default-export
export function createSchemaRepository(source) {
  // DA lists a missing site as empty (or 404), so a site with no content at all doesn't exist.
  async function siteMissing({ org, site }) {
    const listed = await source.list({ path: `/${org}/${site}` });
    return listed.status === NOT_FOUND || (!listed.error && !listed.items.length);
  }

  async function list({ org, site }) {
    const listed = await source.list({ path: schemasFolder(org, site) });
    // A site without schemas has no schemas folder yet; DA lists that as empty or 404.
    if (listed.error && listed.status !== NOT_FOUND) {
      return { error: listed.error, status: listed.status };
    }
    // `.html` schema documents, and on Helix 6 the standard's `.json` files (one entry per name)
    const exts = await onHlx6({ org, site }) ? ['html', 'json'] : ['html'];
    const byName = new Map();
    (listed.items ?? [])
      .filter((item) => item?.name && exts.includes(item.ext))
      .forEach(({ name, lastModified }) => {
        const known = byName.get(name);
        if (!known || (lastModified ?? 0) > (known.lastModified ?? 0)) byName.set(name, { name, lastModified });
      });
    const items = [...byName.values()];
    if (!items.length && await siteMissing({ org, site })) return { items, siteMissing: true };
    const { permissions } = listed;
    return permissions ? { items, permissions } : { items };
  }

  const onHlx6 = ({ org, site }) => (source.hlx6 ? source.hlx6(`/${org}/${site}`) : Promise.resolve(false));

  async function read({ org, site, name }) {
    // Helix 6: the standard's `.json` first; a model saved before that is still a `.html` document
    // (the source bus answers a missing file without CORS headers, so the browser reports a
    // failed request, not a 404: any failure falls back to the `.html` document)
    if (await onHlx6({ org, site })) {
      const json = await source.read({ path: schemaJsonPath(org, site, name) });
      if (!json.error) return parseSchemaJson(json.text);
    }
    const result = await source.read({ path: schemaPath(org, site, name) });
    if (result.error) {
      const error = result.status === NOT_FOUND ? 'Not found' : result.error;
      return { error, status: result.status };
    }
    return unwrapSchemaHtml(result.text);
  }

  // SC Model Editor: saving also publishes the model, so the public API and apps follow it
  const save = async ({
    org, site, name, json,
  }) => {
    // Helix 6: the standard's `.json` (Engineering's Schema Editor reads only that there)
    if (await onHlx6({ org, site })) {
      return source.write({ path: schemaJsonPath(org, site, name), text: schemaJson(json), type: 'application/json' });
    }
    const path = schemaPath(org, site, name);
    const written = await source.write({ path, text: wrapSchemaHtml(json) });
    if (!written.ok || !source.publish) return written;
    const published = await source.publish({ path });
    return published.ok ? written : { ok: false, error: `Saved, but not published. ${published.error} Save again to retry.` };
  };

  const remove = async ({ org, site, name }) => {
    if (await onHlx6({ org, site })) {
      const removed = await source.remove({ path: schemaJsonPath(org, site, name) });
      // a model saved before the standard was a `.html` document: that goes too
      const older = await source.remove({ path: schemaPath(org, site, name) });
      return removed.ok || older.ok ? { ok: true } : removed;
    }
    return source.remove({ path: schemaPath(org, site, name) });
  };

  return {
    list, read, save, remove,
  };
}
