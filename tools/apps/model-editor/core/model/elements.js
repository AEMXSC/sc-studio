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
// The element catalogue: one table drives the palette, inspector sections and node creation.

import { deriveKey } from './keys.js';

let idCounter = 0;

/** Node ids only need to be unique within an editing session; they are never serialized. */
export function createId() {
  idCounter += 1;
  return `n${idCounter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export const FORMAT_VARIANTS = Object.freeze(['date', 'time', 'date-time']);
/** String variants stored as `x-semantic-type`; `enum` and `format` take precedence over them. */
export const SEMANTIC_VARIANTS = Object.freeze(['long-text', 'rich-text']);
/**
 * SC Model Editor: Content Fragment features as `x-` annotations the SC SDK ignores
 * (AEMXSC sc-hls-prototype docs/annotations.md). String variants stored as `x-semantic-type`.
 */
export const ANNOTATION_VARIANTS = Object.freeze(['asset', 'reference']);
/** Array variants: a list of tag ids from the site taxonomy. */
export const ARRAY_VARIANTS = Object.freeze(['tags', 'mixed']);
/** Object variants: David Nuescheler's image (an object with src, alt, width, height). */
export const OBJECT_VARIANTS = Object.freeze(['image']);
export const PRIMITIVE_KINDS = Object.freeze(['string', 'number', 'integer', 'boolean']);

// named as in AEM's Content Fragment Model editor
const PALETTE_SECTIONS = Object.freeze([
  { id: 'basic', label: 'Data types' },
  { id: 'datetime', label: 'Date and time' },
  { id: 'references', label: 'References and tags' },
  { id: 'structure', label: 'Composite' },
]);

const freezeAll = (table) => Object.freeze(Object.fromEntries(
  Object.entries(table).map(([id, el]) => [id, Object.freeze({ id, ...el })]),
));

/** `class`: compatibility class for switching elements in place; `sections`: inspector ids. */
export const ELEMENTS = freezeAll({
  text: {
    label: 'Single line text',
    icon: 'text',
    kind: 'string',
    variant: 'text',
    class: 'string',
    palette: 'basic',
    description: 'One line of text.',
    sections: ['general', 'length', 'pattern', 'default', 'flags'],
  },
  longText: {
    label: 'Multi line text',
    icon: 'textArea',
    kind: 'string',
    variant: 'long-text',
    class: 'string',
    palette: 'basic',
    description: 'Plain text over several lines.',
    sections: ['general', 'length', 'pattern', 'default', 'flags'],
  },
  richText: {
    label: 'Rich text',
    icon: 'richText',
    kind: 'string',
    variant: 'rich-text',
    class: 'string',
    palette: 'basic',
    description: 'Multi line text with headings, lists and links.',
    sections: ['general', 'length', 'pattern', 'default', 'flags', 'richFormat'],
  },
  choice: {
    label: 'Enumeration',
    icon: 'choice',
    kind: 'string',
    variant: 'choice',
    class: 'string',
    palette: 'basic',
    description: 'One value from a fixed list.',
    sections: ['general', 'choices', 'default'],
  },
  number: {
    label: 'Number',
    icon: 'number',
    kind: 'number',
    class: 'numeric',
    palette: 'basic',
    description: 'Any number, including decimals.',
    sections: ['general', 'range', 'default', 'flags'],
  },
  integer: {
    label: 'Integer',
    icon: 'integer',
    kind: 'integer',
    class: 'numeric',
    palette: 'basic',
    description: 'A number without decimals.',
    sections: ['general', 'range', 'default', 'flags'],
  },
  boolean: {
    label: 'Boolean',
    icon: 'boolean',
    kind: 'boolean',
    class: 'boolean',
    palette: 'basic',
    description: 'An on / off switch.',
    sections: ['general', 'default'],
  },
  date: {
    label: 'Date',
    icon: 'calendar',
    kind: 'string',
    variant: 'date',
    class: 'string',
    palette: 'datetime',
    description: 'A calendar date without a time zone.',
    sections: ['general', 'default'],
  },
  time: {
    label: 'Time',
    icon: 'clock',
    kind: 'string',
    variant: 'time',
    class: 'string',
    palette: 'datetime',
    description: 'A time of day without a time zone.',
    sections: ['general', 'default'],
  },
  dateTime: {
    label: 'Date and time',
    icon: 'dateTime',
    kind: 'string',
    variant: 'date-time',
    class: 'string',
    palette: 'datetime',
    description: 'An exact moment, stored in UTC.',
    sections: ['general', 'default'],
  },
  asset: {
    label: 'Content Reference',
    icon: 'image',
    kind: 'string',
    variant: 'asset',
    class: 'reference',
    palette: 'references',
    description: 'An image or other asset from AEM Assets, stored as its delivery URL.',
    sections: ['general', 'asset'],
  },
  reference: {
    label: 'Fragment Reference',
    icon: 'link',
    kind: 'string',
    variant: 'reference',
    class: 'reference',
    palette: 'references',
    description: 'Another record, of the models you allow, stored as its path.',
    sections: ['general', 'fragmentReference'],
  },
  tags: {
    label: 'Tags',
    icon: 'tag',
    kind: 'array',
    variant: 'tags',
    class: 'tags',
    palette: 'references',
    description: 'Tags from the site taxonomy, stored as their ids.',
    sections: ['general', 'taxonomy'],
  },
  image: {
    label: 'Image',
    icon: 'image',
    kind: 'object',
    variant: 'image',
    class: 'image',
    palette: 'references',
    description: 'An image with its alt text and size, previewed and edited in a dialog (David\'s image type).',
    sections: ['general', 'fields'],
  },
  group: {
    label: 'Composite',
    icon: 'group',
    kind: 'object',
    class: 'object',
    palette: 'structure',
    description: 'A set of named fields, edited together (Render as Composite Field).',
    sections: ['general', 'fields'],
  },
  mixedList: {
    label: 'Multiple field, several models',
    icon: 'component',
    kind: 'array',
    variant: 'mixed',
    class: 'mixed',
    palette: 'structure',
    description: 'Entries of several components; the author picks one per entry (Composite with several models).',
    sections: ['general', 'mixed'],
  },
  list: {
    label: 'Multiple field',
    icon: 'list',
    kind: 'array',
    class: 'array',
    palette: 'structure',
    description: 'Any number of entries of the same kind (Render as Multiple Field).',
    sections: ['general', 'items'],
  },
});

const DEFAULT_CHOICES = Object.freeze(['Option 1', 'Option 2']);

/** The element id of a node; null for references and unsupported nodes. */
export function elementOf(node) {
  if (!node) return null;
  if (node.kind === 'string') {
    return Object.values(ELEMENTS).find((el) => el.variant === node.variant)?.id ?? 'text';
  }
  if (node.kind === 'object' && OBJECT_VARIANTS.includes(node.variant)) {
    return Object.values(ELEMENTS).find((el) => el.variant === node.variant)?.id ?? null;
  }
  if (node.kind === 'array' && ARRAY_VARIANTS.includes(node.variant)) {
    return Object.values(ELEMENTS).find((el) => el.variant === node.variant)?.id ?? null;
  }
  return Object.values(ELEMENTS).find((el) => el.kind === node.kind && !el.variant)?.id ?? null;
}

export function elementFor(node) {
  const id = elementOf(node);
  return id ? ELEMENTS[id] : null;
}

/** With `siblingKeys` (a Group child), the node gets a unique key derived from its title. */
export function createNode(elementId, { siblingKeys = null, title } = {}) {
  const el = ELEMENTS[elementId];
  if (!el) throw new Error(`Unknown element "${elementId}"`);
  const node = { id: createId(), kind: el.kind, title: title ?? el.label };
  if (el.variant) node.variant = el.variant;
  if (el.variant === 'choice') node.enum = [...DEFAULT_CHOICES];
  if (el.kind === 'object') node.children = [];
  if (el.kind === 'array') node.item = null;
  if (el.variant === 'tags') node.item = { id: createId(), kind: 'string', title: 'Tag' };
  if (el.variant === 'reference') node.refSchemas = [];
  if (el.variant === 'mixed') node.choices = [];
  if (el.variant === 'image') {
    const part = (kind, key, title, extra = {}) => ({
      id: createId(), kind, key, title, keyLocked: false, keyManual: true, ...extra,
    });
    node.children = [
      part('string', 'src', 'Image URL', { required: true }),
      part('string', 'alt', 'Alt text', { translatable: true }),
      part('integer', 'width', 'Width', { minimum: 0 }),
      part('integer', 'height', 'Height', { minimum: 0 }),
    ];
  }
  if (Array.isArray(siblingKeys)) node.key = deriveKey(node.title, siblingKeys);
  return node;
}

export function createRefNode(def, { siblingKeys = null } = {}) {
  const node = {
    id: createId(), kind: 'ref', refDefId: def.id, title: '',
  };
  if (Array.isArray(siblingKeys)) node.key = deriveKey(def.node.title || def.name, siblingKeys);
  return node;
}

export function paletteBySection() {
  return PALETTE_SECTIONS.map((section) => ({
    ...section,
    elements: Object.values(ELEMENTS).filter((el) => el.palette === section.id),
  }));
}

const SCHEMA_DIALECT = 'https://json-schema.org/draft/2020-12/schema';

export function createModel({ name, title, rootElement = 'group' }) {
  return {
    version: 1,
    name,
    root: createNode(rootElement, { title }),
    defs: [],
    rootExtras: { $schema: SCHEMA_DIALECT },
  };
}
