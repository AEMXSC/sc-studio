/*
 * Adapted from Frescopa Studio (scdemos/demo tools/frescopa-studio/form.js, Apache-2.0),
 * by Kunwar Saluja. Unchanged apart from this note.
 */
/**
 * Renders a DA structured content form from the da-sc-sdk model.
 * The SDK owns state, validation and storage format; this file only draws inputs
 * and turns input events into engine calls. Field names, help text, options and
 * limits all come from the schema, so a schema change needs no code change here.
 * Model reference: https://github.com/adobe/da-sc-sdk/blob/main/docs/model-builder.md
 */

// one id per pointer: every character but letters and digits is escaped
const idFor = (pointer) => `field${pointer.replace(/[^a-z0-9]/gi, (c) => `_${c.charCodeAt(0).toString(16)}_`)}`;

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value);
  });
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

const help = (node) => node.description && el('p', { class: 'field-help', id: `${idFor(node.pointer)}-help` }, node.description);
const errorSlot = (node) => el('p', { class: 'field-error', id: `${idFor(node.pointer)}-error`, 'data-error-for': node.pointer });

const pad = (n) => String(n).padStart(2, '0');
/** A stored UTC date-time as a datetime-local value in the author's time zone. */
function toLocalInput(value) {
  const date = new Date(value ?? '');
  if (!value || Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
/** A datetime-local value (the author's time zone) as the stored UTC date-time. */
function toUtc(value) {
  const date = new Date(value); // a datetime-local value parses as local time
  return value && !Number.isNaN(date.getTime()) ? `${date.toISOString().slice(0, 16)}:00Z` : value;
}

/**
 * The stored rich text, made safe to edit in place. The SDK already keeps only its rich-text
 * subset; this also drops active content in case a value got in another way.
 */
function safeHtml(html) {
  const doc = new DOMParser().parseFromString(String(html ?? ''), 'text/html');
  doc.body.querySelectorAll('script, style, iframe, object, embed, img, svg, form, input, button').forEach((n) => n.remove());
  doc.body.querySelectorAll('*').forEach((n) => [...n.attributes].forEach(({ name, value }) => {
    const scripted = name === 'href' && /^\s*(javascript|data|vbscript):/i.test(value);
    if (name.startsWith('on') || scripted || !['href', 'title'].includes(name)) n.removeAttribute(name);
  }));
  return doc.body.innerHTML;
}

/** Rich text (x-semantic-type "rich-text"): edited in place; the SDK canonicalizes what's stored. */
function richText(node, engine, common) {
  const editor = el('div', {
    ...common,
    class: 'rich',
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-label': node.label,
    contenteditable: node.readonly ? 'false' : 'true',
    'aria-readonly': node.readonly ? 'true' : null,
  });
  editor.innerHTML = safeHtml(node.value);
  editor.addEventListener('input', () => engine.setField(node.pointer, editor.innerHTML));
  // pasted text arrives as text: no styles or markup from other apps
  editor.addEventListener('paste', (e) => {
    e.preventDefault();
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
  });
  return editor;
}

function richTools(editor) {
  const tool = (text, label, run) => {
    const button = el('button', { type: 'button', 'aria-label': label, title: label }, text);
    button.addEventListener('mousedown', (e) => e.preventDefault()); // keep the selection
    button.addEventListener('click', () => {
      editor.focus();
      run();
      editor.dispatchEvent(new Event('input'));
    });
    return button;
  };
  /* eslint-disable no-alert */
  return el('div', { class: 'rich-tools' },
    tool('B', 'Bold', () => document.execCommand('bold')),
    tool('I', 'Italic', () => document.execCommand('italic')),
    tool('•', 'Bulleted list', () => document.execCommand('insertUnorderedList')),
    tool('1.', 'Numbered list', () => document.execCommand('insertOrderedList')),
    tool('🔗', 'Link', () => {
      const href = window.prompt('Link address (https://…)');
      if (href && /^(https?:|mailto:|\/)/i.test(href)) document.execCommand('createLink', false, href);
    }));
  /* eslint-enable no-alert */
}

function control(node, engine) {
  const id = idFor(node.pointer);
  const describedBy = [node.description && `${id}-help`, `${id}-error`].filter(Boolean).join(' ');
  const common = {
    id, 'aria-describedby': describedBy, 'data-pointer': node.pointer, readonly: node.readonly || null,
  };
  const formatTypes = { date: 'date', 'date-time': 'datetime-local', time: 'time' };

  if (node.kind === 'boolean') {
    const input = el('input', { ...common, type: 'checkbox', disabled: node.readonly || null });
    input.checked = node.value === true;
    input.addEventListener('change', () => engine.setField(node.pointer, input.checked));
    return input;
  }

  if (node.semanticType === 'rich-text' && !node.enumValues && !node.format) return richText(node, engine, common);

  let input;
  if (node.enumValues) {
    input = el('select', common,
      el('option', { value: '' }, ''),
      ...node.enumValues.map((v) => el('option', { value: v }, String(v))));
  } else if (node.semanticType === 'long-text') {
    input = el('textarea', { ...common, rows: 3, maxlength: node.validation?.maxLength });
  } else if (node.kind === 'number' || node.kind === 'integer') {
    input = el('input', {
      ...common,
      type: 'number',
      step: node.kind === 'integer' ? 1 : 'any',
      min: node.validation?.minimum,
      max: node.validation?.maximum,
    });
  } else {
    input = el('input', { ...common, type: formatTypes[node.format] ?? 'text', maxlength: node.validation?.maxLength });
  }
  // date-times are stored in UTC (YYYY-MM-DDTHH:mm:00Z) and shown in the author's time zone
  const dateTime = node.format === 'date-time' && !node.enumValues;
  input.value = dateTime ? toLocalInput(node.value) : node.value ?? '';
  input.addEventListener('input', () => {
    const value = dateTime ? toUtc(input.value) : input.value;
    const numeric = node.kind === 'number' || node.kind === 'integer';
    engine.setField(node.pointer, numeric && value !== '' ? Number(value) : value);
  });
  return input;
}

function field(node, engine) {
  const input = control(node, engine);
  input.dataset.label = node.label; // the plain label, for tools that decorate the field
  const labelText = el('span', { class: 'field-label' }, node.label, node.required && el('span', { class: 'field-required', 'aria-hidden': 'true' }, ' *'));
  if (node.kind === 'boolean') {
    return el('div', { class: 'field field-check' }, el('label', { for: input.id }, input, labelText), help(node), errorSlot(node));
  }
  const tools = input.classList.contains('rich') && !node.readonly ? richTools(input) : null;
  return el('div', { class: 'field' }, el('label', { for: input.id }, labelText), help(node), tools, input, errorSlot(node));
}

const children = (node, engine, rerender) => node.children.map((child) => render(child, engine, rerender));

/** An object's fields without a group box: locked together when the object is read-only. */
function fields(node, engine, rerender) {
  return el('fieldset', { class: 'fields', disabled: node.readonly || null }, ...children(node, engine, rerender));
}

function group(node, engine, rerender) {
  // a read-only group disables everything in it, whatever its fields say
  return el('fieldset', { class: 'group', disabled: node.readonly || null },
    el('legend', {}, node.label),
    help(node),
    ...children(node, engine, rerender),
    errorSlot(node));
}

function list(node, engine, rerender) {
  const count = node.items.length;
  // after the form is redrawn, focus goes back where the author was working
  const change = (fn, focusAfter) => () => { fn(); rerender(focusAfter); };
  const items = node.items.map((item, index) => {
    // an entry of a list with several models is named by its model (David's engine)
    const model = item.variants && item.variantIndex >= 0 ? item.variants[item.variantIndex] : null;
    const text = item.kind === 'object'
      ? item.children.find((c) => c.kind === 'string' && !c.enumValues && !c.readonly && c.value)?.value
      : null;
    const title = [model, text || (model ? '' : `${node.itemLabel} ${index + 1}`)].filter(Boolean).join(': ');
    const tools = el('div', { class: 'item-tools' });
    const tool = (icon, label, action, disabled, focusAfter) => {
      const button = el('button', {
        type: 'button', class: 'item-tool', title: label, 'aria-label': `${label}: ${title}`, disabled,
      }, el('i', { class: `i i-${icon}`, 'aria-hidden': 'true' }));
      button.addEventListener('click', change(action, focusAfter));
      tools.append(button);
    };
    const moved = (to) => `[data-item="${node.pointer}/${to}"] .item-tool:not(:disabled)`;
    tool('chevronup', 'Move up', () => engine.moveItem(node.pointer, index, index - 1), index === 0, moved(index - 1));
    tool('chevrondown', 'Move down', () => engine.moveItem(node.pointer, index, index + 1), index === count - 1, moved(index + 1));
    tool('delete', 'Remove', () => engine.removeItem(item.pointer), false, `[data-add="${node.pointer}"]`);
    const body = { object: () => [fields(item, engine, rerender)], array: () => [list(item, engine, rerender)] }[item.kind]
      ?.() ?? [field(item, engine)];
    return el('li', { class: 'item', 'data-item': item.pointer }, el('div', { class: 'item-head' }, el('span', { class: 'item-title' }, title), tools), ...body);
  });
  const full = node.maxItems !== undefined && count >= node.maxItems;
  const add = el('button', {
    type: 'button', class: 'item-add', disabled: full, 'data-add': node.pointer,
  }, `Add ${(node.itemLabel ?? 'entry').toLowerCase()}`);
  // a list with several models (David's engine): the author picks the entry's model first
  const kinds = node.itemVariants?.length ? el('select', { class: 'item-kind', 'aria-label': `Model of the new ${(node.itemLabel ?? 'entry').toLowerCase()}` },
    ...node.itemVariants.map((label, i) => el('option', { value: i }, label))) : null;
  add.addEventListener('click', change(() => (kinds ? engine.addItem(node.pointer, Number(kinds.value)) : engine.addItem(node.pointer)),
    `[data-item="${node.pointer}/${count}"] :is(input, select, textarea, .rich)`));
  return el('fieldset', { class: 'group', disabled: node.readonly || null },
    el('legend', {}, node.label),
    help(node),
    el('ol', { class: 'items' }, ...items),
    kinds ? el('div', { class: 'item-adder' }, kinds, add) : add,
    errorSlot(node));
}

function render(node, engine, rerender) {
  if (node.kind === 'union') {
    return el('p', { class: 'field-error' }, `${node.label}: this value matches none of its models. Fix it in the source.`);
  }
  if (node.kind === 'object') return group(node, engine, rerender);
  if (node.kind === 'array') return list(node, engine, rerender);
  if (node.kind === 'unsupported') return null;
  return field(node, engine);
}

/**
 * Draws the whole form; it redraws itself after list items are added, removed or moved.
 * @param {HTMLFormElement} form
 * @param {object} engine da-sc-sdk engine
 * @param {object} [options]
 * @param {(form: HTMLFormElement) => void} [options.decorate] runs after every draw,
 *   e.g. to add a picker button next to a field (inputs carry data-pointer)
 * @param {string} [options.focusAfter] selector to focus once drawn
 */
export function renderForm(form, engine, { decorate, focusAfter } = {}) {
  const rerender = (next) => renderForm(form, engine, { decorate, focusAfter: next });
  const { root } = engine.getState().model;
  form.replaceChildren(root.kind === 'array' ? list(root, engine, rerender) : fields(root, engine, rerender));
  showErrors(form, engine);
  decorate?.(form);
  if (focusAfter) form.querySelector(focusAfter)?.focus();
}

/** Shows the engine's current validation messages next to their fields. */
export function showErrors(form, engine) {
  const { errors } = engine.getState().validation;
  form.querySelectorAll('[data-error-for]').forEach((slot) => {
    const message = errors[slot.dataset.errorFor]?.message ?? '';
    slot.textContent = message;
    const input = form.querySelector(`[data-pointer="${CSS.escape(slot.dataset.errorFor)}"]`);
    if (input) input.setAttribute('aria-invalid', message ? 'true' : 'false');
  });
  return Object.keys(errors).length;
}
