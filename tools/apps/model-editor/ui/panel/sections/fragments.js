/*
 * SC Model Editor: settings for the Content Fragment features, as in AEM's Content Fragment
 * Model editor: Translatable and Unique, Content Reference types, Fragment Reference allowed
 * models, Tags taxonomy, and the model's Governance model. Stored as x- annotations
 * (AEMXSC sc-hls-prototype docs/annotations.md); the SC SDK ignores them.
 */

import { html, nothing } from 'da-lit';
import { section, switchField, textField } from './controls.js';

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

const ASSET_TYPES = [
  { value: 'image', text: 'Images' },
  { value: 'video', text: 'Videos' },
  { value: 'document', text: 'Documents' },
];

export function asset(ctx) {
  const selected = ctx.node.assetTypes ?? [];
  return section('asset', 'Content Reference', html`
    <p class="hint">Authors pick from AEM Assets or upload; the record stores the delivery URL.</p>
    ${checkList(ASSET_TYPES, selected, (assetTypes) => ctx.update({ assetTypes: assetTypes.length ? assetTypes : undefined }), { label: 'Accept' })}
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
