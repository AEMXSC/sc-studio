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
// Page mode sends from its own toolbar (#publish-btn). The record panel it shows beside the page reuses
// record mode's toolbar (.live-head), so each action there must be hidden in page mode, or page mode
// shows two Send buttons (#32 did). These checks read studio.html and studio.css; no browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../studio.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../studio.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// selectors of every rule that sets display: none
const hiding = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, , body]) => /display:\s*none/.test(body))
  .flatMap(([, sel]) => sel.split(',').map((s) => s.trim()));

// the record toolbar's markup: from <div class="live-head"> to its closing tag
function liveHead() {
  const start = html.indexOf('<div class="live-head">');
  assert.ok(start >= 0, 'studio.html has the record toolbar (.live-head)');
  let depth = 0;
  const re = /<(\/?)div\b[^>]*>/g;
  re.lastIndex = start;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (!depth) return html.slice(start, m.index);
  }
  throw new Error('.live-head is not closed');
}

// what page mode keeps from the record toolbar: the view switch and the record's status
const KEPT_IN_PAGE_MODE = new Set(['live-json-toggle', 'live-status']);

test('page mode hides every action of the record toolbar, so it shows one Send', () => {
  const head = liveHead();
  const ids = [...head.matchAll(/<(button|a|div|sc-[a-z-]+)\b[^>]*\bid="([^"]+)"[^>]*>/g)]
    .filter(([tag, el]) => el !== 'div' || /\bpopover\b/.test(tag))
    .map(([, , id]) => id)
    .filter((id) => !KEPT_IN_PAGE_MODE.has(id));
  assert.ok(ids.includes('live-send'), 'the record toolbar has its Send');
  const shown = ids.filter((id) => id !== 'edit-schema' && !hiding.includes(`.page-mode #${id}`));
  assert.deepEqual(shown, [], 'add ".page-mode #<id>" to the page-mode display: none rule in studio.css, or to KEPT_IN_PAGE_MODE here if page mode needs it');
});

test('page mode keeps its own Send', () => {
  assert.match(html, /id="publish-btn"/);
  assert.ok(!hiding.includes('.page-mode #publish-btn'));
});

test('a menu button hides when every item in its menu starts hidden', () => {
  const buttons = [...html.matchAll(/<button\b[^>]*\bid="([^"]+)"[^>]*\bpopovertarget="([^"]+)"/g)];
  for (const [, button, menu] of buttons) {
    assert.match(html, new RegExp(`\\bid="${menu}"[^>]*\\bpopover\\b`), `#${button} opens #${menu}, which exists`);
    // menus only (class="menu"): a flat list of links and buttons
    const m = html.match(new RegExp(`<div\\b[^>]*\\bclass="menu"[^>]*\\bid="${menu}"[^>]*>([\\s\\S]*?)</div>`));
    if (!m) continue;
    const items = [...m[1].matchAll(/<(a|button)\b([^>]*)>/g)];
    assert.ok(items.length, `#${menu} has items`);
    if (!items.every(([, , attrs]) => /\shidden\b/.test(attrs))) continue;
    const ok = hiding.some((s) => s.startsWith(`#${button}:has(`) && s.includes(`#${menu}`) && s.includes('[hidden]'));
    assert.ok(ok, `#${button} would open an empty #${menu}: hide it with "#${button}:has(+ #${menu} > …[hidden])"`);
  }
});

test('page mode has a back link to the site\'s files, like record mode\'s header', () => {
  // the bar is <sc-canvas-header> (ui/canvas-header): its start group, in page mode
  assert.match(html, /<sc-canvas-header\b[^>]*\bid="header"/);
  const header = readFileSync(new URL('../ui/canvas-header/canvas-header.js', import.meta.url), 'utf8');
  const start = header.slice(header.indexOf('renderStart()'), header.indexOf('data-action="undo"'));
  assert.match(start, /this\.mode === 'page'[\s\S]*<a class="back"[^>]*target="_top"/, 'the back link opens before Undo, in the top window, in page mode');
});
