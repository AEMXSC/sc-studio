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
/** The model's definition for a node: its own, or the $defs entry it points to. */
const resolve = (schema, node) => {
  const ref = node?.$ref && String(node.$ref).split('/').pop();
  return ref ? { ...schema?.$defs?.[ref], ...node } : node ?? {};
};

/** A field's kind, for its icon: text, long text, image, list, reference, choice, yes/no, group. */
export function fieldKind(node) {
  const semantic = node?.['x-semantic-type'];
  if (['image', 'asset'].includes(semantic) || node?.['x-asset']) return 'media';
  if (['long-text', 'rich-text', 'richtext', 'html'].includes(semantic) || node?.format === 'html') return 'richtext';
  if (semantic === 'tags' || node?.['x-taxonomy']) return 'tags';
  if (node?.['x-reference'] || semantic === 'reference') return 'reference';
  if (node?.type === 'array') return 'list';
  if (Array.isArray(node?.enum)) return 'choice';
  if (node?.type === 'boolean') return 'boolean';
  if (node?.type === 'object') return 'group';
  return 'text';
}

/** The record's top-level fields: key, label and kind, in the model's order. */
export function outlineFields(schema) {
  return Object.entries(schema?.properties ?? {}).map(([key, raw]) => {
    const node = resolve(schema, raw);
    return {
      key,
      label: node.title || key,
      kind: fieldKind(node),
      required: (schema.required ?? []).includes(key),
    };
  });
}
