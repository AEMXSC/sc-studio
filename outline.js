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
 * Record mode's Outline (ui/outline/outline.js, <sc-outline>): the record's fields and its
 * sections, as Experience Workspace's form outline draws them, from the SDK engine's model.
 * Click a row to go to it (a section: the whole section); the row being edited is marked, and
 * so is every row with an error.
 */
import './ui/outline/outline.js';

const find = (form, pointer) => form.querySelector(`[data-item="${CSS.escape(pointer)}"]`)
  ?? form.querySelector(`[data-pointer="${CSS.escape(pointer)}"]`)
  ?? form.querySelector(`[data-add="${CSS.escape(pointer)}"]`)?.closest('fieldset')
  ?? form.querySelector(`[data-pointer^="${CSS.escape(`${pointer}/`)}"]`);

/**
 * @param {object} o
 * @param {HTMLElement} o.el the <sc-outline>
 * @param {HTMLElement} o.form the live form
 * @param {object} o.engine the record's SDK engine (its model is the outline)
 * @param {() => string[]} o.errors the pointers with a validation error
 * @param {Promise<Map<string, string>>} [o.names] the site's records' names, by path
 * @returns {{ refresh: () => void }}
 */
export default function startOutline({
  el, form, engine, errors, names,
}) {
  // a section that references a record is named by it once the names arrive
  names?.then((byPath) => { el.recordName = (path) => byPath.get(path); });
  el.addEventListener('jump', ({ detail: { pointer } }) => {
    // Experience Workspace's form (ui/form) goes to a field itself, as from EW's Outline
    const ew = form.querySelector('sc-form');
    if (ew) {
      ew.select(pointer);
      return;
    }
    const target = find(form, pointer);
    if (!target) return;
    const item = target.matches('[data-item]');
    // a section opens at its top; a field is centred
    target.scrollIntoView({ block: item ? 'start' : 'center', behavior: 'smooth' });
    const box = item ? target : target.closest('.field, fieldset');
    box?.classList.add('outline-flash');
    setTimeout(() => box?.classList.remove('outline-flash'), 1200);
    const input = item ? target.querySelector('input, textarea, select, [contenteditable="true"]') : target;
    if (input?.matches('input, textarea, select, [contenteditable]')) input.focus({ preventScroll: true });
  });
  // the field being edited is the outline's current row (EW's form says which, as `select`)
  form.addEventListener('select', (e) => { el.current = e.detail.pointer; });
  form.addEventListener('focusin', (e) => {
    const pointer = e.target.closest('[data-pointer]')?.dataset.pointer;
    if (pointer) el.current = pointer;
  });
  el.hidden = false;

  const refresh = () => {
    el.root = engine.getState().model.root;
    el.errors = errors?.() ?? [];
  };
  refresh();
  return { refresh };
}
