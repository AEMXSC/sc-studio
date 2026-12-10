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
const pick = (props, keys) => Object.fromEntries(keys.map((k) => [k, props[k]]));

/** The blocks of a list's Group: its `x-blocks`, kept to what its Choice offers. */
function blocksOf(items) {
  const spec = items?.['x-blocks'];
  const props = items?.properties ?? {};
  const choice = props[spec?.key];
  if (!Array.isArray(spec?.blocks) || !choice) return null;
  const blocks = spec.blocks
    .filter((b) => typeof b?.value === 'string' && (!choice.enum || choice.enum.includes(b.value)))
    .map((b) => ({
      value: b.value,
      title: b.title ?? b.value,
      fields: (b.fields ?? []).filter((f) => f !== spec.key && Object.hasOwn(props, f)),
    }));
  return blocks.length ? { key: spec.key, blocks } : null;
}

/**
 * The record's list of sections, for the page builder: a top-level List of one Group, whose
 * Choice (`x-blocks.key`) says which block an entry is, and whose `x-blocks` says which of the
 * Group's fields each block shows. Plain JSON Schema that the SDK accepts, no oneOf:
 *
 *   sections: { type: 'array', items: { type: 'object',
 *     properties: { type: { type: 'string', enum: ['hero', 'quote'] }, headline, quote, author },
 *     'x-blocks': { key: 'type',
 *       blocks: [{ value: 'hero', title: 'Hero', fields: ['headline'] }] } } }
 */
export function sectionsField(schema) {
  const entry = Object.entries(schema?.properties ?? {})
    .find(([, p]) => p?.type === 'array' && blocksOf(p.items));
  if (!entry) return null;
  const [key, prop] = entry;
  const { key: blockKey, blocks } = blocksOf(prop.items);
  const blockOf = (item) => blocks.find((b) => b.value === item?.[blockKey]);
  return {
    key,
    pointer: `/data/${key}`,
    label: prop.title ?? key,
    blockKey,
    blocks,
    variants: blocks.map((b) => b.title),
    blockOf,
    /** An entry's block as a model: its title and only its own fields. */
    modelOf: (item) => {
      const block = blockOf(item);
      return block && { title: block.title, properties: pick(prop.items.properties, block.fields) };
    },
  };
}

/** Required references: parts of the page its model fixes in place (an ISI, say). */
export const lockedFields = (schema) => (schema?.required ?? [])
  .filter((k) => schema.properties?.[k]?.['x-semantic-type'] === 'reference')
  .map((k) => ({ key: k, label: schema.properties[k].title ?? k }));

/** A section's name in Layers: its model, then its first text. */
export function itemTitle(item, model) {
  const first = Object.entries(model?.properties ?? {})
    .find(([k, p]) => p?.type === 'string' && p.const === undefined && typeof item?.[k] === 'string' && item[k].trim());
  const text = first ? item[first[0]].replace(/<[^>]*>/g, '').trim() : '';
  return { model: model?.title ?? 'Section', text: text.length > 48 ? `${text.slice(0, 47)}…` : text };
}
