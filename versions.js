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
 * Record mode's Versions view (the Info rail's second icon), as the Content Fragment editor's:
 * the record's history from DA or, for sites moved to Helix 6, the Source Bus, newest first. Saved versions can be compared with the record
 * as it is now, field by field, and restored; edits without a saved copy are listed as history.
 * Restoring first saves the current record as a version, so a restore can itself be undone.
 * A copy is kept only when a version is created: "Save version" does that, and so does Publish.
 */
import { convertHtmlToJson } from './tools/deps/da-sc-sdk/dist/index.js';
import { when } from './core/model/versions.js';
import { changedFields, versionRows } from './core/model/record-helpers.js';
import versionApi from './adapters/version-api.js';

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return el;
};

/**
 * @param {object} o
 * @param {{ org: string, site: string, path: string }} o.doc
 * @param {(url: string, opts?: object) => Promise<Response>} o.daFetch
 * @param {() => object} o.draft the record's data as it is now
 * @param {() => Promise<void>} o.saved resolves when the live form's pending save is done
 * @param {(title: string) => string} o.labelFor a field's title, for the comparison
 * @param {(label: string) => Promise<boolean>} [o.createVersion] the live form's, which also
 *   keeps its change watcher from reloading for the version's new last-saved time
 * @param {() => Promise<void>} [o.onRestored] after a restore; reloads Studio when not given
 * @returns {{ render: (container: HTMLElement) => Promise<void>,
 *   renderTimeline: (container: HTMLElement, o?: { email?: string }) => Promise<void>,
 *   create: (label: string) => Promise<boolean> }}
 */
export default function startVersions({
  doc, daFetch, draft, saved, labelFor, createVersion, onRestored,
}) {
  const api = versionApi({ ...doc, daFetch });

  async function create(label) {
    if (createVersion) return createVersion(label);
    await saved();
    return api.create(label);
  }

  async function versionData(url) {
    const html = await api.read(url);
    const { json, error } = convertHtmlToJson({ html });
    if (error) throw new Error(error);
    return { html, json };
  }

  async function render(container) {
    const note = (text) => make('p', { className: 'info-note', textContent: text });
    container.replaceChildren(note('Loading…'));
    const rows = versionRows(await api.list().catch(() => []));

    const form = make('form', { className: 'version-new' });
    const input = make('input', {
      type: 'text', name: 'label', placeholder: 'Label (optional)', ariaLabel: 'Version label',
    });
    const button = make('button', { type: 'submit', className: 'ghost', textContent: 'Save version' });
    form.append(input, button);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      button.disabled = true;
      const ok = await create(input.value.trim());
      button.disabled = false;
      if (ok) render(container);
      else form.after(note('Couldn\'t save a version. Try again.'));
    });

    const list = make('ol', { className: 'version-list' });
    rows.forEach((row) => list.append(item(row, container)));
    // the history also lists edits with no copy kept: those can't be compared or restored
    const savedCount = rows.filter((r) => r.url).length;
    container.replaceChildren(...[
      form,
      note('A saved version keeps a copy you can compare and restore. Preview & Publish saves one too.'),
      rows.length && !savedCount ? note('No saved versions yet. The edits below have no copy to compare or restore.') : null,
      rows.length ? list : note('No history yet.'),
    ].filter(Boolean));
  }

  /** Puts a saved version back: the record as it is now is saved as a version first. */
  async function restoreRow(row) {
    const { html } = await versionData(row.url);
    if (!await create('Before restore')) throw new Error('Couldn\'t save the current record first, so nothing was restored.');
    // to the store the site reads: DA, or the Source Bus for sites moved to Helix 6
    const r = await api.write(html);
    if (!r.ok) throw new Error(`Couldn't restore (${r.status}).`);
    if (onRestored) {
      await onRestored(); // the caller redraws its views from the restored record
    } else {
      window.location.reload(); // the form, the channel and the history from the restored record
    }
  }

  /** A version's fields that differ from the record as it is now, as a table (or "Same as now."). */
  async function diffView(row) {
    const { json } = await versionData(row.url);
    const diff = changedFields(json.data, draft());
    return diff.length
      ? make(
        'table',
        {},
        make('tr', {}, make('th', { textContent: 'Field' }), make('th', { textContent: 'This version' }), make('th', { textContent: 'Now' })),
        ...diff.map((d) => make('tr', {}, make('td', { textContent: labelFor(d.key) }), make('td', { textContent: d.then }), make('td', { textContent: d.now }))),
      )
      : make('p', { className: 'info-note', textContent: 'Same as now.' });
  }

  function item(row, container) {
    const li = make('li', { className: `version${row.url ? ' saved' : ''}` });
    li.append(...[
      make('div', { className: 'version-when', textContent: when(row.at) }),
      row.label ? make('div', { className: 'version-label', textContent: row.label }) : null,
      make('div', { className: 'version-by', textContent: row.url ? `Saved version${row.by ? ` · ${row.by}` : ''}` : `Edited${row.by ? ` by ${row.by}` : ''} · no saved copy` }),
    ].filter(Boolean));
    if (!row.url) return li;
    const actions = make('div', { className: 'version-actions' });
    const compare = make('button', { type: 'button', className: 'ghost', textContent: 'Compare' });
    const restore = make('button', { type: 'button', className: 'ghost', textContent: 'Restore' });
    const out = make('div', { className: 'version-diff' });
    compare.addEventListener('click', async () => {
      if (out.childElementCount) { out.replaceChildren(); return; }
      try {
        out.replaceChildren(await diffView(row));
      } catch (error) {
        out.replaceChildren(make('p', { className: 'info-note', textContent: error.message }));
      }
    });
    restore.addEventListener('click', async () => {
      // eslint-disable-next-line no-alert
      if (!window.confirm(`Restore the version from ${when(row.at)}? The record as it is now is saved as a version first.`)) return;
      restore.disabled = true;
      try {
        await restoreRow(row);
      } catch (error) {
        restore.disabled = false;
        out.replaceChildren(make('p', { className: 'info-note', textContent: error.message }));
      }
    });
    actions.append(compare, restore);
    li.append(actions, out);
    return li;
  }

  /*
   * The same history as Experience Workspace's Versions panel draws it (da-live
   * canvas/ew-canvas-versions): All / Only me, a (+) that adds a named version, then a timeline
   * of Current, the saved versions and the edits between them, grouped as "N changes". A saved
   * version compares on click and restores from its … menu.
   */
  const icon = (name) => make('i', { className: `i i-${name}`, ariaHidden: 'true' });
  const dateOf = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const timeOf = (t) => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  let filter = 'all';
  let adding = false;

  /** Saved versions on their own; edits between two of them as one group, as EW's buildDisplayItems. */
  function displayItems(rows, email) {
    const mine = (r) => !email || filter === 'all' || r.by.split(', ').includes(email);
    const items = [];
    rows.filter(mine).forEach((r) => {
      const last = items.at(-1);
      if (r.url) items.push(r);
      else if (last && !last.url) last.audits.push(r);
      else items.push({ audits: [r] });
    });
    return items;
  }

  function confirmRestore(row) {
    return new Promise((resolve) => {
      const name = row.label || dateOf(row.at);
      const box = make('dialog', { className: 'ver-dialog' });
      const cancel = make('button', { type: 'button', className: 'ver-btn', textContent: 'Cancel' });
      const ok = make('button', { type: 'button', className: 'ver-btn primary', textContent: 'Restore' });
      box.append(
        make('h3', { textContent: 'Restore version' }),
        make('p', {}, 'Replace the record with the content from ', make('strong', { textContent: name }), '? The record as it is now is saved as a version first.'),
        make('div', { className: 'ver-dialog-actions' }, cancel, ok),
      );
      const done = (v) => { box.close(); box.remove(); resolve(v); };
      cancel.addEventListener('click', () => done(false));
      ok.addEventListener('click', () => done(true));
      box.addEventListener('cancel', () => done(false));
      document.body.append(box);
      box.showModal();
    });
  }

  async function renderTimeline(container, { email } = {}) {
    const loading = make('p', { className: 'ver-note', textContent: 'Loading…' });
    container.replaceChildren(loading);
    const rows = versionRows(await api.list().catch(() => []));
    const draw = () => {
      const seg = (value, text) => {
        const b = make('button', {
          type: 'button', className: `ver-seg${filter === value ? ' is-selected' : ''}`, textContent: text, ariaPressed: String(filter === value),
        });
        b.addEventListener('click', () => { filter = value; draw(); });
        return b;
      };
      const add = make('button', {
        type: 'button', className: 'icon ver-add', title: 'Create version', ariaLabel: 'Create version', disabled: adding,
      }, icon('addcircle'));
      add.addEventListener('click', () => { adding = true; draw(); });
      const toolbar = make('div', { className: 'ver-toolbar' }, email ? make('div', { className: 'ver-segment', role: 'group', ariaLabel: 'Filter versions' }, seg('all', 'All'), seg('me', 'Only me')) : make('span'), add);

      const list = make('ul', { className: 'ver-list' });
      if (adding) list.append(newRow());
      const current = make('li', { className: 'ver-entry is-current' }, make('span', { className: 'ver-icon' }, icon('targetsmall')), make('span', { className: 'ver-name', textContent: 'Current' }));
      list.append(current);
      displayItems(rows, email).forEach((it) => list.append(it.url ? versionRow(it) : auditRow(it)));
      container.replaceChildren(toolbar, list);
    };

    function newRow() {
      const input = make('input', {
        type: 'text', name: 'label', className: 'ver-input', placeholder: 'Version name', value: `Version ${dateOf(Date.now())}`, ariaLabel: 'Version name',
      });
      const save = make('button', { type: 'submit', className: 'ver-btn', textContent: 'Save' });
      const cancel = make('button', {
        type: 'button', className: 'icon', title: 'Cancel', ariaLabel: 'Cancel',
      }, icon('close'));
      const form = make('form', { className: 'ver-new-row' }, input, make('div', { className: 'ver-new-actions' }, save, cancel));
      cancel.addEventListener('click', () => { adding = false; draw(); });
      form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { adding = false; draw(); } });
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        save.disabled = true;
        input.readOnly = true;
        save.textContent = 'Saving…';
        const ok = await create(input.value.trim());
        adding = false;
        if (ok) renderTimeline(container, { email });
        else { draw(); container.prepend(make('p', { className: 'ver-note err', textContent: 'Couldn\'t save a version. Try again.' })); }
      });
      queueMicrotask(() => { input.focus(); input.select(); });
      return make('li', { className: 'ver-entry is-new' }, make('span', { className: 'ver-icon' }), form);
    }

    function versionRow(row) {
      const out = make('div', { className: 'ver-diff' });
      const more = make('button', {
        type: 'button', className: 'icon ver-more', title: 'More actions', ariaLabel: 'More actions', ariaHasPopup: 'menu',
      }, icon('more'));
      const compareItem = make('button', { type: 'button', role: 'menuitem', textContent: 'Compare' });
      const restoreItem = make('button', { type: 'button', role: 'menuitem', textContent: 'Restore' });
      const menu = make('div', { className: 'ver-menu', role: 'menu', hidden: true }, make('p', { className: 'ver-menu-head', textContent: 'Actions' }), restoreItem, compareItem);
      const info = make('div', { className: 'ver-info' }, ...[
        make('span', { className: 'ver-name', textContent: row.label || dateOf(row.at) }),
        make('span', { className: 'ver-meta', textContent: `${dateOf(row.at)}, ${timeOf(row.at)}` }),
        row.by ? make('span', { className: 'ver-user', textContent: row.by }) : null,
      ].filter(Boolean));
      const line = make('div', { className: 'ver-row', tabIndex: 0, role: 'button' }, info, more);
      const li = make('li', { className: 'ver-entry is-version' }, make('span', { className: 'ver-icon' }, icon('targetsmall')), make('div', { className: 'ver-body' }, line, menu, out));
      const compare = async () => {
        if (li.classList.contains('is-comparing')) { li.classList.remove('is-comparing'); out.replaceChildren(); return; }
        li.closest('.ver-list')?.querySelectorAll('.is-comparing').forEach((o) => { o.classList.remove('is-comparing'); o.querySelector('.ver-diff')?.replaceChildren(); });
        li.classList.add('is-comparing');
        out.replaceChildren(make('p', { className: 'ver-note', textContent: 'Comparing…' }));
        try { out.replaceChildren(await diffView(row)); } catch (error) { out.replaceChildren(make('p', { className: 'ver-note err', textContent: error.message })); }
      };
      line.addEventListener('click', compare);
      line.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); compare(); } });
      const closeMenu = () => { menu.hidden = true; more.removeAttribute('data-active'); };
      more.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = menu.hidden;
        document.querySelectorAll('.ver-menu').forEach((m) => { m.hidden = true; });
        menu.hidden = !open;
        more.toggleAttribute('data-active', open);
        if (open) setTimeout(() => document.addEventListener('click', closeMenu, { once: true }));
      });
      compareItem.addEventListener('click', () => { closeMenu(); if (!li.classList.contains('is-comparing')) compare(); });
      restoreItem.addEventListener('click', async () => {
        closeMenu();
        if (!await confirmRestore(row)) return;
        out.replaceChildren(make('p', { className: 'ver-note', textContent: 'Restoring…' }));
        try {
          await restoreRow(row);
          renderTimeline(container, { email });
        } catch (error) {
          out.replaceChildren(make('p', { className: 'ver-note err', textContent: error.message }));
        }
      });
      return li;
    }

    function auditRow({ audits }) {
      const n = audits.length;
      return make('li', { className: 'ver-entry is-audit' }, make('details', {}, make('summary', {}, make('span', { className: 'ver-icon' }, icon('chevrondown')), make('span', { className: 'ver-name', textContent: `${n} change${n > 1 ? 's' : ''}` })), make('ul', { className: 'ver-audits' }, ...audits.map((a) => make('li', {}, make('span', { className: 'ver-meta', textContent: `${dateOf(a.at)}, ${timeOf(a.at)}` }), a.by ? make('span', { className: 'ver-user', textContent: a.by }) : null)))));
    }

    draw();
  }

  return { render, renderTimeline, create };
}
