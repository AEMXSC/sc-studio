/*
 * SC Model Editor: settings for the Content Fragment features, as in AEM's Content Fragment
 * Model editor: Translatable and Unique, Content Reference types, Fragment Reference allowed
 * models, Tags taxonomy, and the model's Governance model. Stored as x- annotations
 * (AEMXSC sc-hls-prototype docs/annotations.md); the SC SDK ignores them.
 */

import { html, nothing } from 'da-lit';
import { section, switchField, textField } from './controls.js';
import { addDiscriminators } from '../../../core/model/commands.js';
import { discriminatorOf } from '../../../core/model/lint.js';
import { optionalProperties, sharedSchemaOf } from '../../../core/model/shared.js';

/** The site's model names, for the reference and governance pickers. Listed once per site. */
const siteModels = new Map();
function modelsOf(ctx) {
  const { store } = ctx;
  const key = `${store.org}/${store.site}`;
  const known = ctx.view.get('siteModels');
  if (known) return known;
  if (!siteModels.has(key)) {
    siteModels.set(key, store.repository.list({ org: store.org, site: store.site })
      .then((r) => (r.items ?? []).map((i) => i.name).sort())
      .catch(() => []));
  }
  siteModels.get(key).then((names) => {
    if (!ctx.view.get('siteModels')) ctx.view.set('siteModels', names);
  });
  return null;
}

function checkList(options, selected, onChange, { label }) {
  const toggle = (value, on) => onChange(on ? [...selected, value] : selected.filter((v) => v !== value));
  return html`
    <fieldset class="check-list">
      <legend class="eyebrow">${label}</legend>
      ${options.map(({ value, text }) => html`
        <se-checkbox .checked=${selected.includes(value)}
          @change=${(e) => toggle(value, e.target.checked)}>${text}</se-checkbox>`)}
    </fieldset>
  `;
}

export function flags(ctx) {
  return section('flags', 'Translation and uniqueness', html`
    ${switchField(ctx, 'translatable', 'Translatable', {
    description: 'Sent for translation with the record, as Content Fragment fields marked Translatable.',
  })}
    ${switchField(ctx, 'unique', 'Unique', {
    description: 'No two records of this model may hold the same value. Authors are warned in SC Studio.',
  })}
  `);
}

// Adrian Kozma's asset section: which properties of an image (a shared schema) authors must fill
// in. The SDK fixes the rest of its shape.
function toggleRequired(ctx, key, on) {
  const rest = (ctx.node.requiredProperties ?? []).filter((k) => k !== key);
  const next = on ? [...rest, key] : rest;
  ctx.update({ requiredProperties: next.length ? next : undefined });
}

export function asset(ctx) {
  const { node } = ctx;
  const properties = optionalProperties(node);
  if (!properties.length) return nothing;
  const { title } = sharedSchemaOf(node);
  const required = node.requiredProperties ?? [];
  return section('asset', title, html`
    ${properties.map((p) => html`
      <se-checkbox .checked=${required.includes(p.key)}
        description=${`Authors must fill in the ${p.title.toLowerCase()} of the ${title.toLowerCase()}.`}
        @change=${(e) => toggleRequired(ctx, p.key, e.target.checked)}>Require ${p.title.toLowerCase()}</se-checkbox>
    `)}
  `);
}

export function fragmentReference(ctx) {
  const models = modelsOf(ctx);
  const selected = ctx.node.refSchemas ?? [];
  const options = [...new Set([...(models ?? []), ...selected])].sort()
    .map((name) => ({ value: name, text: name === ctx.model.name ? `${name} (this model)` : name }));
  return section('fragmentReference', 'Fragment Reference', html`
    <p class="hint">Authors pick a record of these models; the record stores its path. GraphQL
      returns the linked record in the same query.</p>
    ${models === null ? html`<p class="hint">Loading the site's models…</p>` : nothing}
    ${options.length
    ? checkList(options, selected, (refSchemas) => ctx.update({ refSchemas }), { label: 'Allowed models' })
    : nothing}
    ${models && !selected.length ? html`<p class="notice">Pick at least one model, or any record can be chosen.</p>` : nothing}
  `);
}

export function taxonomy(ctx) {
  return section('taxonomy', 'Tags', html`
    ${textField(ctx, 'taxonomyPath', 'Taxonomy sheet', {
    placeholder: '/taxonomy',
    description: 'A sheet in the site with tag, title and category columns. Defaults to /taxonomy.',
  })}
    ${textField(ctx, 'taxonomyCategory', 'Category', {
    placeholder: 'e.g. therapeutic-area',
    description: 'Only tags of this category are offered. Leave empty for all.',
  })}
  `);
}

/** On the model root: the governance model whose records sit beside this model's records. */
export function governance(ctx) {
  const models = (modelsOf(ctx) ?? []).filter((name) => name !== ctx.model.name);
  const current = ctx.node.governance ?? '';
  const options = [...new Set([...models, ...(current ? [current] : [])])].sort();
  return section('governance', 'Governance', html`
    <p class="hint">Metadata kept beside each record and never delivered, like an asset's
      metadata schema in AEM: review status, owner, expiry. SC Studio shows it in a Governance tab.</p>
    <se-picker label="Governance model" .value=${current}
      .options=${[{ value: '', label: 'None' }, ...options.map((name) => ({ value: name, label: name }))]}
      @change=${(e) => ctx.update({ governance: e.detail.value || undefined })}></se-picker>
  `);
}

/**
 * On the model root: the component whose fields are the model's own metadata, shown in SC
 * Studio's Info › Metadata under the shared Schema name and Title. Saved as "x-metadata".
 */
export function metadataFields(ctx) {
  const current = ctx.node.metadataFields ?? '';
  const names = ctx.model.defs.filter((d) => d.node.kind === 'object').map((d) => d.name);
  const options = [...new Set([...names, ...(current ? [current] : [])])].sort();
  return section('metadataFields', 'Metadata fields', html`
    <p class="hint">The model's own metadata, under the record's Schema name and Title: owner,
      review status, job code. Build the fields as a component, then pick it here. Each field is
      delivered with the record, or kept internal (its Internal switch).</p>
    <se-picker label="Metadata component" .value=${current}
      .options=${[{ value: '', label: 'None' }, ...options.map((name) => ({ value: name, label: name }))]}
      @change=${(e) => ctx.update({ metadataFields: e.detail.value || undefined })}></se-picker>
    ${current && !names.includes(current) ? html`<p class="notice">No component is named ${current}. Pick another, or None.</p>` : nothing}
  `);
}

/** On a field: kept beside the record and never delivered, when it's one of the model's metadata fields. */
export function internal(ctx) {
  return section('internal', 'Metadata', html`
    ${switchField(ctx, 'internal', 'Internal', {
    description: 'As a metadata field: kept beside the record and never published (review status, reviewers). Off: saved in the record\'s metadata and delivered with it.',
  })}
  `);
}

/* ---- David Nuescheler's schema features ---- */

/** A list whose entries are one of several components (oneOf), rendered by David's engine. */
export function mixed(ctx) {
  const { model, node } = ctx;
  const selected = node.choices ?? [];
  const options = model.defs.map((def) => {
    const kind = def.node.kind === 'object' ? discriminatorOf(def.node) : null;
    return { value: def.id, text: kind ? `${def.name} (${kind.key}: ${kind.value})` : def.name };
  });
  const untyped = selected.map((id) => model.defs.find((d) => d.id === id))
    .filter((def) => def && def.node.kind === 'object' && !discriminatorOf(def.node));
  return section('mixed', 'Several models', html`
    <p class="hint">Each entry is one of these components; authors pick one when they add an entry
      (a Composite with several models). David Nuescheler's engine renders it: SC Studio and his form
      editor. The SC SDK and the da.live form editor don't yet.</p>
    ${textField(ctx, 'itemTitle', 'Entry label', { placeholder: 'Entry' })}
    ${options.length
    ? checkList(options, selected, (choices) => ctx.update({ choices }), { label: 'Components' })
    : html`<p class="notice">Create components first, on the Components page.</p>`}
    ${untyped.length ? html`
      <p class="notice">${untyped.map((d) => d.name).join(', ')} ${untyped.length === 1 ? 'has' : 'have'} no fixed type field yet, so entries can't be told apart.</p>
      <div class="row-actions"><button type="button" class="nx-action-btn"
        @click=${() => ctx.dispatch(addDiscriminators, { nodeId: node.id })}>Add type fields</button></div>` : nothing}
  `);
}

/** Rich text as the SC SDK stores it, or as David's form editor does (long-text + html). */
export function richFormat(ctx) {
  return section('richFormat', 'Stored as', html`
    <se-picker label="Rich text format" .value=${ctx.node.htmlHint ? 'html' : 'rich-text'}
      .options=${[
    { value: 'rich-text', label: 'rich-text (SC SDK, SC Studio, Kozma)' },
    { value: 'html', label: "long-text + HTML (David's form editor)" },
  ]}
      @change=${(e) => ctx.update({ htmlHint: e.detail.value === 'html' || undefined })}></se-picker>
    <p class="hint">Both hold the same HTML; tools read the one they know. Use one per site.</p>
  `);
}
