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
 * Referenced records, edited in the right rail: a reference's Open puts that record's form in
 * the rail, over the page's, with a breadcrumb back (Page › Adventure section › Alpine). As
 * Contentful's slide-in editor does, the author never leaves the page they're composing.
 *
 * - The referenced record is its own record: it autosaves, and has its own Preview and Publish.
 * - Its drafts go to the channel too, so the page shows the change as it's typed.
 * - One level is live at a time; a reference inside it opens one more level. Back closes the
 *   level (after its last save) and reopens the one before from DA.
 */
import { startLiveForm } from './live.js';
import { studioRecordUrl } from '../../adapters/shell.js';

const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls ?? '', textContent: text ?? '' });

/** A record's name for the breadcrumb: its title, headline or name, else its slug. */
function nameOf(handle, path) {
  const data = handle?.draft?.() ?? {};
  const name = ['title', 'headline', 'name'].map((k) => data[k]).find((v) => typeof v === 'string' && v.trim());
  return name?.trim() || path.split('/').pop();
}

/**
 * @param {object} o
 * @param {{ pane, crumbs, form, status, send, newTab }} o.els the rail; `send` is an `sc-send`
 * @param {object} o.doc the page's record { org, site, path }
 * @param {Function} o.daFetch
 * @param {string} o.token
 * @param {(path: string, data: object) => void} o.onDraft
 * @param {(path: string, tiers: string[]) => void} o.onPublished
 * @param {(open: boolean) => void} o.onToggle the rail switched between the page and a record
 * @param {() => void} o.onHistory undo/redo availability changed
 */
export default function startNested({
  els, doc, daFetch, token, repoConfig, onDraft, onPublished, onToggle, onHistory,
}) {
  const stack = []; // [{ path, name }]: the open records, the last one live
  let current = null; // its live form
  let opening = Promise.resolve();

  /** The trail: ← Page, then each open record (the clicks are handled below, on els.crumbs). */
  function drawCrumbs() {
    const back = make('button', 'crumb crumb-back', '← Page');
    back.type = 'button';
    back.title = 'Back to the page';
    back.dataset.level = '-1';
    const trail = stack.map((level, i) => {
      if (i === stack.length - 1) return make('span', 'crumb crumb-here', level.name);
      const b = make('button', 'crumb', level.name);
      b.type = 'button';
      b.dataset.level = String(i);
      return b;
    });
    const sep = () => {
      const s = make('span', 'crumb-sep', '›');
      s.setAttribute('aria-hidden', 'true');
      return s;
    };
    els.crumbs.replaceChildren(back, ...trail.flatMap((c) => [sep(), c]));
  }

  /**
   * Closes the live level (after its last save), then opens stack[index] live. `openNext` opens
   * a record its references point to, one level deeper.
   */
  async function show(index, openNext) {
    stack.length = index + 1;
    await current?.close();
    current = null;
    const { path } = stack[index];
    els.form.replaceChildren();
    els.status.textContent = 'Loading…';
    els.send.disabled = true;
    els.newTab.onclick = () => window.open(studioRecordUrl(doc.org, doc.site, path), '_blank', 'noopener');
    drawCrumbs();
    try {
      current = await startLiveForm({
        doc: { ...doc, path },
        daFetch,
        token,
        repoConfig,
        els: {
          form: els.form, status: els.status, send: els.send,
        },
        onDraft: (data) => {
          onDraft(path, data);
          stack[index].name = nameOf(current, path);
          drawCrumbs();
        },
        onPublished: (tiers) => onPublished(path, tiers),
        onHistory,
        openRecord: openNext,
      });
      stack[index].name = nameOf(current, path);
      drawCrumbs();
    } catch (error) {
      els.status.textContent = error.message;
    }
    onHistory();
  }

  /** Opens a referenced record in the rail, one level deeper. */
  function open(path) {
    if (typeof path !== 'string' || !path.startsWith('/')) return opening;
    opening = opening.then(async () => {
      if (stack.at(-1)?.path === path) return;
      stack.push({ path, name: path.split('/').pop() });
      els.pane.hidden = false;
      onToggle(true);
      await show(stack.length - 1, open);
    });
    return opening;
  }

  /** Back to the page: the open record saves first. */
  function closeAll() {
    if (!stack.length) return opening;
    opening = opening.then(async () => {
      stack.length = 0;
      await current?.close();
      current = null;
      els.pane.hidden = true;
      onToggle(false);
      onHistory();
    });
    return opening;
  }

  els.crumbs.addEventListener('click', (e) => {
    const level = e.target.closest('button[data-level]')?.dataset.level;
    if (level === undefined) return;
    if (level === '-1') closeAll();
    else opening = opening.then(() => show(Number(level), open));
  });

  return {
    open,
    closeAll,
    /** The live form of the open record, or null when the rail shows the page. */
    current: () => current,
    isOpen: () => stack.length > 0,
  };
}
