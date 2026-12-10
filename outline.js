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
/*
 * Record mode's left rail: the record's fields, in the model's order, as the Content Fragment
 * editor lists them. Click one to go to it in the form; a field with an error is marked.
 */
import { outlineFields } from './core/model/fields.js';

const make = (tag, props = {}) => Object.assign(document.createElement(tag), props);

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
export default function startOutline({
  el, form, schema, errors,
}) {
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
