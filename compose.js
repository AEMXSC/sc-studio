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
 * Compose layout for a record that is a page built from sections (a top-level list of blocks,
 * see core/model/sections.js): Layers on the left, the page in the middle, and on the right only
 * the selected item's fields, as Contentful Studio and Contentstack Studio lay out their page
 * builders.
 *
 *   Layers   Page (the record's own fields) · its sections, dragged here to reorder ·
 *            the references the model requires, shown locked: always on the page
 *   Rail     Page: every field but the sections · Section n: that section's fields only
 *
 * The channel's page selects with structured-content-select; Studio answers every selection
 * with structured-content-focus, so the page outlines and scrolls to it.
 */
import { sectionsField, lockedFields, itemTitle } from './core/model/sections.js';

/* an icon per section model, as Layers in Contentful and Contentstack have; others get a block */
const ICONS = {
  benefit: '<path d="M5 12.5 10 17l9-10"/>',
  stat: '<path d="M5 19V11M12 19V5M19 19v-6"/>',
  quote: '<path d="M6 17c2-1 3-3 3-6H6V7h4v4M14 17c2-1 3-3 3-6h-3V7h4v4"/>',
  adventure: '<path d="m3 19 6-10 4 6 3-4 5 8z"/>',
  'trail alert': '<path d="M12 4 2.5 20h19zM12 10v4M12 17v.5"/>',
  'field notes': '<path d="M6 4h9l3 3v13H6zM9 10h6M9 14h6"/>',
  'call to action': '<rect x="3" y="8" width="18" height="8" rx="4"/><path d="M10 12h4"/>',
  block: '<rect x="5" y="6" width="14" height="12" rx="2"/>',
};
function icon(model) {
  const span = document.createElement('span');
  span.className = 'layer-icon';
  span.setAttribute('aria-hidden', 'true');
  // fixed markup from ICONS above, never content
  span.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[String(model).toLowerCase()] ?? ICONS.block}</svg>`;
  return span;
}

const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', textContent: text ?? '' });
/**
 * @param {object} o
 * @param {HTMLElement} o.layers the Layers panel
 * @param {HTMLFormElement} o.form the live form
 * @param {HTMLElement} o.title the rail's heading
 * @param {HTMLButtonElement} o.remove the rail's Delete section button
 * @param {HTMLButtonElement} o.record the rail's crumb to the whole record
 * @param {object} o.live the live form's handle (schema, draft, listAction)
 * @param {(message: object) => void} o.focusPage posts to the channel's page
 * @param {(variant: number|null) => void} o.dragPage tells the page a block is being dragged
 */
export function startCompose({
  layers, form, title, remove, record, live, focusPage, dragPage, onSelect = () => {},
}) {
  const field = sectionsField(live.schema);
  const locked = lockedFields(live.schema);
  const ALL = 'all'; // the whole record: every field, as DA's form editor shows it
  let selected = null; // null: the page; a number: that section; ALL: the whole record
  let dragged = -1; // a layer being dragged to another place
  let adding = -1; // a block (a section model) being dragged in from the palette

  const count = () => (live.draft()[field.key] ?? []).length;

  /** In each section only its block's fields; one with no block yet shows its Choice. */
  function showBlockFields(list) {
    const items = live.draft()[field.key] ?? [];
    list.querySelectorAll(':scope > .items > .item').forEach((li) => {
      const block = field.blockOf(items[Number(li.dataset.item.split('/').pop())]);
      const keep = new Set(block ? block.fields : [field.blockKey]);
      li.querySelectorAll(':scope > .fields > *').forEach((child) => {
        const input = child.querySelector('[data-pointer], [data-add]');
        const at = input?.dataset.pointer ?? input?.dataset.add ?? '';
        child.hidden = !keep.has(at.slice(li.dataset.item.length + 1).split('/')[0]);
      });
    });
  }

  /** Shows only the selected item's fields, or all of them; runs after every draw of the form. */
  function filter() {
    const list = form.querySelector(`[data-add="${CSS.escape(field.pointer)}"]`)?.closest('fieldset.group');
    const root = form.firstElementChild;
    if (!list || !root) return;
    const all = selected === ALL;
    const page = selected === null;
    [...root.children].forEach((child) => { child.hidden = all ? false : (child === list ? page : !page); });
    list.classList.toggle('compose-one', !page && !all); // one section: its fields without the list's boxes
    showBlockFields(list);
    if (page) return;
    [...list.children].forEach((child) => {
      child.hidden = all ? false : !child.classList.contains('items');
    });
    list.querySelectorAll(':scope > .items > .item').forEach((item) => {
      item.hidden = all ? false : item.dataset.item !== `${field.pointer}/${selected}`;
      const head = item.querySelector(':scope > .item-head');
      if (head) head.hidden = !all; // one section: its name and Delete are in the rail's heading
    });
  }

  /** The record's name: its name, title or headline. */
  const recordName = () => {
    const data = live.draft();
    return ['name', 'title', 'headline'].map((k) => data[k])
      .find((v) => typeof v === 'string' && v.trim())?.trim() || 'This record';
  };
  record.addEventListener('click', () => select(ALL));

  /** Which parts have a validation error: the page's own fields, and each section by index. */
  function errorsIn() {
    const pointers = live.errorPointers?.() ?? [];
    const sections = new Set();
    let page = false;
    pointers.forEach((p) => {
      const m = p.startsWith(`${field.pointer}/`) ? /^(\d+)/.exec(p.slice(field.pointer.length + 1)) : null;
      if (m) sections.add(Number(m[1]));
      else page = true;
    });
    return { page, sections, any: pointers.length > 0 };
  }

  function heading() {
    remove.hidden = typeof selected !== 'number';
    record.hidden = selected === ALL;
    record.textContent = `${recordName()} ›`;
    record.title = `Every field of ${recordName()}, as one form`;
    if (selected === ALL) {
      title.textContent = `${recordName()} · whole record`;
      return;
    }
    if (selected === null) {
      title.textContent = 'Page';
      return;
    }
    const item = live.draft()[field.key]?.[selected];
    title.textContent = `${field.label} · ${selected + 1} of ${count()} · ${itemTitle(item, field.modelOf(item)).model}`;
  }

  /** Deletes a section; the one after it (or before, at the end) is selected next. */
  function deleteAt(i) {
    live.listAction({ action: 'remove', pointer: field.pointer, from: i });
    const n = count();
    select(n ? Math.min(i, n - 1) : null);
  }
  remove.addEventListener('click', () => { if (typeof selected === 'number') deleteAt(selected); });

  /** Adds a section of a model at a place, and selects it. */
  function addAt(to, variant) {
    live.listAction({
      action: 'add', pointer: field.pointer, to, variant,
    });
    select(to);
  }

  /*
   * Blocks (Experience Workspace's word): the models a section can be, as tiles. Drag one onto the page or into Layers to
   * put it exactly there, or click it to add it at the end. Built once, never redrawn, so a drag
   * in progress keeps its tile.
   */
  const palette = make('div', 'palette');
  field.variants.forEach((name, variant) => {
    const tile = make('button', 'palette-tile');
    Object.assign(tile, { type: 'button', draggable: true, title: `${name}: drag onto the page, or click to add at the end` });
    tile.append(icon(name), make('span', '', name));
    tile.addEventListener('click', () => addAt(count(), variant));
    tile.addEventListener('dragstart', (e) => {
      adding = variant;
      e.dataTransfer.effectAllowed = 'copy';
      e.dataTransfer.setData('text/plain', name);
      tile.classList.add('dragging');
      dragPage(variant); // the page shows where it can go
    });
    tile.addEventListener('dragend', () => {
      adding = -1;
      tile.classList.remove('dragging');
      dragPage(null);
    });
    palette.append(tile);
  });
  const tree = make('div', 'layers-tree');
  layers.replaceChildren(make('h2', 'layers-title', 'Blocks'), palette, tree);

  /** A layer row as a drop target: a moved layer goes there, a new block goes in before it. */
  function dropTarget(el, index) {
    el.addEventListener('dragover', (e) => {
      if (dragged < 0 && adding < 0) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = adding >= 0 ? 'copy' : 'move';
      el.classList.add('drop');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drop'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('drop');
      if (adding >= 0) addAt(index, adding);
      else if (dragged >= 0 && dragged !== Math.min(index, count() - 1)) {
        const to = Math.min(index, count() - 1); // dropped on the end: it goes last
        live.listAction({
          action: 'move', pointer: field.pointer, from: dragged, to,
        });
        select(to);
      }
      dragged = -1;
    });
  }

  function row(label, sub, {
    active, onClick, cls = '', model,
  }) {
    const b = make('button', `layer ${cls}${active ? ' on' : ''}`);
    b.type = 'button';
    b.setAttribute('aria-current', active ? 'true' : 'false');
    const name = make('span', 'layer-name', label);
    if (model) name.prepend(icon(model));
    b.append(name, sub ? make('span', 'layer-sub', sub) : '');
    b.addEventListener('click', onClick);
    return b;
  }

  /**
   * A section that references a record (an adventure, say) is named in Layers by that record's
   * name, as the form's picker shows it ("Alpine · 4 days · /path"), not by its path.
   */
  function referenceName(i) {
    const picker = [...form.querySelectorAll('select[data-pointer]')]
      .find((s) => s.dataset.pointer.startsWith(`${field.pointer}/${i}/`) && s.value.startsWith('/'));
    const label = picker?.selectedOptions[0]?.textContent ?? '';
    return label.replace(/\s+·\s+\/\S*$/, '').trim(); // "Name  ·  /path" (annotations.js)
  }

  // reference pickers fill their options after the form draws: name the layers again then
  let renaming;
  new MutationObserver(() => {
    clearTimeout(renaming);
    renaming = setTimeout(() => drawLayers(), 150);
  }).observe(form, { childList: true, subtree: true });

  function drawLayers() {
    const items = live.draft()[field.key] ?? [];
    const errors = errorsIn();
    const list = make('ol', 'layer-items');
    items.forEach((item, i) => {
      const { model, text: first } = itemTitle(item, field.modelOf(item));
      const text = referenceName(i) || first;
      const li = make('li', 'layer-item');
      li.draggable = true;
      const handle = make('span', 'layer-handle', '⠿');
      handle.setAttribute('aria-hidden', 'true');
      const del = make('button', 'layer-tool layer-delete', '✕');
      Object.assign(del, { type: 'button', title: `Delete: ${model}` });
      del.setAttribute('aria-label', del.title);
      del.addEventListener('click', () => deleteAt(i));
      const move = (label, to, disabled) => {
        const b = make('button', 'layer-tool', label);
        Object.assign(b, { type: 'button', disabled, title: `${label === '↑' ? 'Move up' : 'Move down'}: ${model}` });
        b.setAttribute('aria-label', b.title);
        b.addEventListener('click', () => {
          live.listAction({
            action: 'move', pointer: field.pointer, from: i, to,
          });
          select(to);
        });
        return b;
      };
      const bad = errors.sections.has(i);
      const layer = row(model, bad ? `Needs fixing${text ? `: ${text}` : ''}` : text, {
        active: selected === i, onClick: () => select(i), model, cls: bad ? 'layer-error' : '',
      });
      // Delete or Backspace on a focused layer deletes it, as in Contentful and Contentstack
      layer.addEventListener('keydown', (e) => {
        if (e.key !== 'Delete' && e.key !== 'Backspace') return;
        e.preventDefault();
        deleteAt(i);
        layers.querySelector('.layer-item .layer.on, .layer-page')?.focus();
      });
      li.append(handle, layer, move('↑', i - 1, i === 0), move('↓', i + 1, i === items.length - 1), del);
      li.addEventListener('dragstart', (e) => { dragged = i; e.dataTransfer.effectAllowed = 'move'; li.classList.add('dragging'); });
      li.addEventListener('dragend', () => { li.classList.remove('dragging'); dragged = -1; });
      dropTarget(li, i);
      list.append(li);
    });
    // the end of the list: a block dropped here goes last
    const end = make('li', items.length ? 'layer-end' : 'layer-empty', items.length ? '' : 'No sections yet: drag a block here or onto the page.');
    dropTarget(end, items.length);
    list.append(end);

    tree.replaceChildren(
      make('h2', 'layers-title', 'Layers'),
      row(recordName(), errors.any ? 'Whole record: has fields to fix' : 'Whole record: every field, as one form', {
        active: selected === ALL, onClick: () => select(ALL), cls: `layer-record${errors.any ? ' layer-error' : ''}`,
      }),
      row('Page', errors.page ? 'Needs fixing: title, references or other fields' : 'Title, references and other fields', {
        active: selected === null, onClick: () => select(null), cls: `layer-page${errors.page ? ' layer-error' : ''}`,
      }),
      make('h3', 'layers-group', field.label),
      list,
      ...(locked.length ? [make('h3', 'layers-group', 'Fixed by the model')] : []),
      ...locked.map((l) => row(`🔒 ${l.label}`, 'Required: always on the page', {
        onClick: () => {
          select(null);
          form.querySelector(`[data-pointer="${CSS.escape(`/data/${l.key}`)}"]`)?.focus();
        },
        cls: 'layer-locked',
      })),
    );
  }

  function select(index, { fromPage = false } = {}) {
    onSelect();
    const n = count();
    if (index === ALL) selected = ALL;
    else selected = Number.isInteger(index) && index >= 0 && index < n ? index : null;
    filter();
    heading();
    drawLayers();
    form.scrollTop = 0;
    if (!fromPage) focusPage({ pointer: field.pointer, index: pageIndex() });
  }

  /** The section the page outlines: none for the page or the whole record. */
  const pageIndex = () => (typeof selected === 'number' ? selected : null);

  return {
    filter,
    /** The record changed (typing, a list action): names and counts in Layers follow it. */
    refresh() {
      if (typeof selected === 'number' && selected >= count()) selected = count() ? count() - 1 : null;
      filter();
      heading();
      drawLayers();
    },
    select,
    /** The page reloaded: outline the selection there again. */
    resend: () => focusPage({ pointer: field.pointer, index: pageIndex() }),
    /** After a list action from the page: the section it added or moved stays selected. */
    afterAction({ action, to }) {
      if (action === 'add' || action === 'move') select(to);
      else select(null);
    },
    pointer: field.pointer,
  };
}
