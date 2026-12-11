/*
 * Record mode's left rail: the record's fields, in the model's order, as the Content Fragment
 * editor lists them. Click one to go to it in the form; a field with an error is marked.
 */

const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

/** The model's definition for a node: its own, or the $defs entry it points to. */
const resolve = (schema, node) => {
  const ref = node?.$ref && String(node.$ref).split('/').pop();
  return ref ? { ...schema?.$defs?.[ref], ...node } : node ?? {};
};

/** A field's kind, for its icon: text, long text, image, list, reference, choice, yes/no, group. */
export function fieldKind(node) {
  const semantic = node?.['x-semantic-type'];
  // the Structured Content standard's image: the shared Image schema, { src, alt }
  if (['image', 'asset'].includes(semantic) || node?.['x-asset'] || /\/schemas\/shared\/image\//.test(node?.$ref ?? '')) return 'media';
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
    return { key, label: node.title || key, kind: fieldKind(node), required: (schema.required ?? []).includes(key) };
  });
}

const ICONS = {
  text: 'T', richtext: '¶', media: '▣', list: '☰', reference: '⧉', choice: '▾', boolean: '☑', group: '▤', tags: '#',
};

/**
 * @param {object} o
 * @param {HTMLElement} o.el the rail
 * @param {HTMLElement} o.form the live form
 * @param {object} o.schema the record's model
 * @param {() => string[]} o.errors the pointers with a validation error
 * @returns {{ refresh: () => void }}
 */
export default function startOutline({ el, form, schema, errors }) {
  const fields = outlineFields(schema);
  const rows = fields.map((f) => {
    const button = make('button', { type: 'button', className: 'outline-field', title: f.required ? `${f.label} (required)` : f.label });
    button.append(
      make('span', { className: 'outline-icon', textContent: ICONS[f.kind] ?? ICONS.text, ariaHidden: 'true' }),
      make('span', { className: 'outline-label', textContent: f.label }),
    );
    button.addEventListener('click', () => {
      const pointer = `/data/${f.key}`;
      const target = form.querySelector(`[data-pointer="${CSS.escape(pointer)}"]`)
        ?? form.querySelector(`[data-add="${CSS.escape(pointer)}"]`)?.closest('fieldset')
        ?? form.querySelector(`[data-pointer^="${CSS.escape(`${pointer}/`)}"]`);
      if (!target) return;
      target.scrollIntoView({ block: 'center', behavior: 'smooth' });
      target.closest('.field, fieldset')?.classList.add('outline-flash');
      setTimeout(() => target.closest('.field, fieldset')?.classList.remove('outline-flash'), 1200);
      if (target.matches('input, textarea, select, [contenteditable]')) target.focus({ preventScroll: true });
    });
    return { key: f.key, button };
  });
  el.replaceChildren(make('h2', { className: 'outline-title', textContent: 'Fields' }), ...rows.map((r) => r.button));
  el.hidden = false;

  const refresh = () => {
    const bad = errors?.() ?? [];
    rows.forEach(({ key, button }) => {
      const pointer = `/data/${key}`;
      button.classList.toggle('has-error', bad.some((p) => p === pointer || p.startsWith(`${pointer}/`)));
    });
  };
  refresh();
  return { refresh };
}
