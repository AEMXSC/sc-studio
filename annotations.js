/*
 * Content Fragment features from schema annotations (proposal: AEMXSC sc-hls-prototype,
 * docs/annotations.md). The SC SDK ignores x- keywords, so they're read from the raw schema:
 *
 *   "x-semantic-type": "reference", "x-reference": { "schemas": [...] }   record picker
 *   "x-semantic-type": "tags", "x-taxonomy": { "path", "category" }       tag picker
 *   "x-semantic-type": "asset"                                            image card (assets.js)
 *   "x-unique": true                                                      warns on a duplicate
 *   "x-translatable": true                                                badge on the label
 *
 * Records come from the Structured Content API's live index (public). The taxonomy sheet is
 * read from DA with the author's sign-in, like the record itself: EDS serves sheets without
 * CORS headers, so the published copy can't be read from Studio's page.
 */
const SC_API = 'https://sc-api.aem.services';

const escapeKey = (key) => key.replaceAll('~', '~0').replaceAll('/', '~1').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The annotated fields of a schema, each with a pattern for its form pointers. */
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
    const field = {
      pattern: new RegExp(`^${pointer}$`),
      kind: ['reference', 'tags', 'asset'].includes(semantic) ? semantic : null,
      schemas: node['x-reference']?.schemas ?? [],
      taxonomy: node['x-taxonomy']?.path ?? '/taxonomy',
      category: node['x-taxonomy']?.category ?? null,
      unique: node['x-unique'] === true,
      translatable: node['x-translatable'] === true,
      key: pointer.split('/').pop(),
    };
    if (field.kind || field.unique || field.translatable) out.push(field);
    if (semantic === 'tags') return;
    Object.entries(node.properties ?? {}).forEach(([k, child]) => walk(child, `${pointer}/${escapeKey(k)}`, seen));
    if (node.items) walk(node.items, `${pointer}/\\d+`, seen);
    // a list entry that is one of several models (page sections): each model's fields
    (node.oneOf ?? []).forEach((variant) => walk(variant, pointer, seen));
  };
  walk(schema, '/data', new Set());
  return out;
}

const el = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
};

/** Published records of the site, by schema, from the live query index. Cached per form. */
function recordIndex({ org, site }) {
  let pending;
  return () => {
    pending ??= fetch(`${SC_API}/live/${org}/${site}/query.json?limit=1000`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((j) => (j.data ?? []).map((d) => ({ path: d.path, schemaName: d.metadata?.schemaName, data: d.data ?? {} })))
      .catch(() => []);
    return pending;
  };
}

/** The site's taxonomy sheet in DA, /taxonomy (or the path the field names). */
function taxonomyLoader({ org, site }, daFetch) {
  const sheets = new Map();
  return (path) => {
    if (!sheets.has(path)) {
      sheets.set(path, daFetch(`https://admin.da.live/source/${org}/${site}${path}.json`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : { data: [] }))
        .then((j) => j.data ?? [])
        .catch(() => []));
    }
    return sheets.get(path);
  };
}

/** A record's name for a picker: its first short text field. */
const nameOf = (rec) => Object.values(rec.data).find((v) => typeof v === 'string' && v && v.length < 120 && !v.startsWith('/') && !v.startsWith('http')) ?? rec.path;

function referencePicker(input, field, records, openRecord) {
  const select = el('select', { id: input.id, className: input.className });
  select.dataset.pointer = input.dataset.pointer;
  select.dataset.label = input.dataset.label;
  select.setAttribute('aria-describedby', input.getAttribute('aria-describedby') ?? '');
  const open = el('button', {
    type: 'button', className: 'ghost', textContent: 'Open', title: 'Open the referenced record',
  });
  const row = el('div', { className: 'field-row' }, select, open);
  input.replaceWith(row);
  row.append(input);
  input.hidden = true; // the input stays the engine's control; the select drives it
  const sync = () => { open.disabled = !input.value; };
  open.addEventListener('click', () => input.value && openRecord(input.value));
  select.addEventListener('change', () => {
    input.value = select.value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    sync();
  });
  records().then((all) => {
    const allowed = all.filter((r) => !field.schemas.length || field.schemas.includes(r.schemaName))
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    const options = allowed.map((r) => new Option(`${nameOf(r)}  ·  ${r.path}`, r.path));
    if (input.value && !allowed.some((r) => r.path === input.value)) {
      options.unshift(new Option(`${input.value} (not published, or another schema)`, input.value));
    }
    select.replaceChildren(new Option(field.schemas.length ? `Choose a ${field.schemas.join(' or ')}…` : 'Choose a record…', ''), ...options);
    select.value = input.value;
    sync();
  });
}

function tagPicker(fieldset, field, engine, loadTaxonomy) {
  const pointer = fieldset.querySelector('[data-add]')?.dataset.add;
  if (!pointer) return;
  const current = () => engine.getState().document.data[pointer.split('/').pop()] ?? [];
  const chips = el('div', { className: 'tag-picker', role: 'group' });
  chips.setAttribute('aria-label', fieldset.querySelector('legend')?.textContent ?? 'Tags');
  fieldset.querySelector('.items')?.replaceWith(chips);
  fieldset.querySelector('[data-add]')?.remove();
  loadTaxonomy(field.taxonomy).then((rows) => {
    const tags = rows.filter((t) => !field.category || t.category === field.category);
    if (!tags.length) chips.append(el('p', { className: 'field-help', textContent: `No tags in ${field.taxonomy}${field.category ? ` for ${field.category}` : ''}.` }));
    tags.forEach((tag) => {
      const box = el('input', { type: 'checkbox', checked: current().includes(tag.tag) });
      box.addEventListener('change', () => {
        const now = current();
        if (box.checked && !now.includes(tag.tag)) {
          engine.addItem(pointer);
          engine.setField(`${pointer}/${now.length}`, tag.tag);
        } else if (!box.checked && now.includes(tag.tag)) {
          engine.removeItem(`${pointer}/${now.indexOf(tag.tag)}`);
        }
      });
      chips.append(el('label', { className: 'tag-chip', title: tag.tag }, box, ` ${tag.title ?? tag.tag}`));
    });
  });
}

function uniqueCheck(input, field, records, doc, schemaName) {
  const warning = el('p', { className: 'field-warning', role: 'status' });
  input.closest('.field')?.append(warning);
  const check = async () => {
    const value = input.value.trim();
    if (!value) {
      warning.textContent = '';
      return;
    }
    const clash = (await records()).find((r) => r.schemaName === schemaName && r.path !== doc.path && r.data[field.key] === value);
    warning.textContent = clash ? `${value} is already used by ${clash.path}. ${input.dataset.label} must be unique.` : '';
  };
  input.addEventListener('change', check);
  check();
}

/**
 * A form decorator for the annotated fields. `doc` is { org, site, path }; `openRecord(path)`
 * opens another record (a reference's target); `daFetch` reads DA as the author.
 */
export function annotateForm(engine, fields, {
  doc, schemaName, openRecord, daFetch,
}) {
  if (!fields.length) return () => {};
  const records = recordIndex(doc);
  const loadTaxonomy = taxonomyLoader(doc, daFetch);
  const match = (pointer) => fields.find((f) => f.pattern.test(pointer));
  return (form) => {
    form.querySelectorAll('[data-pointer], [data-add]').forEach((node) => {
      const pointer = node.dataset.pointer ?? node.dataset.add;
      const field = match(pointer);
      if (!field) return;
      if (field.translatable && node.dataset.pointer) {
        const label = node.closest('.field')?.querySelector('.field-label');
        if (label && !label.querySelector('.badge')) label.append(el('span', { className: 'badge', textContent: 'Translatable' }));
      }
      if (field.kind === 'asset' && node.dataset.pointer) node.dataset.asset = 'true'; // assets.js draws the card
      if (field.kind === 'reference' && node.tagName === 'INPUT' && !node.hidden) referencePicker(node, field, records, openRecord);
      if (field.kind === 'tags' && node.dataset.add) tagPicker(node.closest('fieldset'), field, engine, loadTaxonomy);
      if (field.unique && node.tagName === 'INPUT') uniqueCheck(node, field, records, doc, schemaName);
    });
  };
}
