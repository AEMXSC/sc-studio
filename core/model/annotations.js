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
const escapeKey = (key) => key.replaceAll('~', '~0').replaceAll('/', '~1').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The annotated fields of a schema, each with a pattern for its form pointers. */
// eslint-disable-next-line import/prefer-default-export
export function annotatedFields(schema) {
  const lookup = (ref) => ref.replace(/^#\//, '').split('/')
    .map((k) => k.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((n, k) => n?.[k], schema);
  const out = [];
  const walk = (raw, pointer, seen) => {
    let node = raw;
    if (raw?.$ref) {
      if (seen.has(raw.$ref)) return; // a component inside itself: forms can't draw it anyway
      node = { ...lookup(raw.$ref), ...raw };
      seen = new Set([...seen, raw.$ref]); // eslint-disable-line no-param-reassign
    }
    if (!node || typeof node !== 'object') return;
    const semantic = node['x-semantic-type'];
    // SC Model Editor marks these with their own annotation; older schemas used x-semantic-type
    let kind = ['reference', 'tags', 'asset'].includes(semantic) ? semantic : null;
    if (node['x-reference']) kind = 'reference';
    if (node['x-taxonomy'] && node.type === 'array') kind = 'tags';
    const field = {
      pattern: new RegExp(`^${pointer}$`),
      kind,
      schemas: node['x-reference']?.schemas ?? [],
      taxonomy: node['x-taxonomy']?.path ?? '/taxonomy',
      category: node['x-taxonomy']?.category ?? null,
      unique: node['x-unique'] === true,
      translatable: node['x-translatable'] === true,
      key: pointer.split('/').pop(),
    };
    if (field.kind || field.unique || field.translatable) out.push(field);
    if (kind === 'tags') return;
    Object.entries(node.properties ?? {}).forEach(([k, child]) => walk(child, `${pointer}/${escapeKey(k)}`, seen));
    if (node.items) walk(node.items, `${pointer}/\\d+`, seen);
    // a list entry that is one of several models (page sections): each model's fields
    (node.oneOf ?? []).forEach((variant) => walk(variant, pointer, seen));
  };
  walk(schema, '/data', new Set());
  return out;
}
