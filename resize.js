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
 * Adjustable panel widths for the compose layout: a divider between Layers and the page, and
 * one between the page and the rail. Drag them, or focus one and use the arrow keys;
 * double-click puts it back. The page takes what's left. Widths are remembered in this browser.
 */
const KEY = 'sc-studio.panel-widths';
const MIN_PAGE = 360; // the page never gets narrower than this
const PANELS = {
  layers: {
    prop: '--layers-w', min: 180, max: 480, initial: 248, label: 'Layers width',
  },
  rail: {
    prop: '--rail-w', min: 300, max: 760, initial: 400, label: 'Fields panel width',
  },
};

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
  } catch {
    return {}; // storage blocked: the defaults
  }
}
function store(widths) {
  try {
    localStorage.setItem(KEY, JSON.stringify(widths));
  } catch { /* not remembered; still applied */ }
}

/**
 * @param {HTMLElement} grid the .studio grid
 * @param {{ layers: HTMLElement, rail: HTMLElement }} dividers
 */
export default function startResize(grid, dividers) {
  const widths = { ...load() };
  const other = (name) => (name === 'layers' ? 'rail' : 'layers');
  const current = (name) => widths[name] ?? PANELS[name].initial;

  function set(name, px) {
    const p = PANELS[name];
    const room = grid.getBoundingClientRect().width - current(other(name)) - MIN_PAGE - 12;
    const width = Math.round(Math.max(p.min, Math.min(p.max, room, px)));
    widths[name] = width;
    grid.style.setProperty(p.prop, `${width}px`);
    dividers[name].setAttribute('aria-valuenow', String(width));
  }

  Object.entries(dividers).forEach(([name, el]) => {
    const p = PANELS[name];
    Object.assign(el, { tabIndex: 0, title: `Drag to resize; double-click to reset (${p.label})` });
    el.setAttribute('role', 'separator');
    el.setAttribute('aria-orientation', 'vertical');
    el.setAttribute('aria-label', p.label);
    el.setAttribute('aria-valuemin', String(p.min));
    el.setAttribute('aria-valuemax', String(p.max));
    set(name, current(name));

    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      document.body.classList.add('resizing'); // frames don't take the pointer mid-drag
    });
    el.addEventListener('pointermove', (e) => {
      if (!el.hasPointerCapture(e.pointerId)) return;
      const box = grid.getBoundingClientRect();
      const half = el.getBoundingClientRect().width / 2; // the pointer is on the divider's middle
      set(name, name === 'layers' ? e.clientX - box.left - half : box.right - e.clientX - half);
    });
    const end = (e) => {
      if (!el.hasPointerCapture(e.pointerId)) return;
      el.releasePointerCapture(e.pointerId);
      document.body.classList.remove('resizing');
      store(widths);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('dblclick', () => {
      set(name, p.initial);
      store(widths);
    });
    el.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 64 : 16;
      // the arrow moves the divider: right widens Layers and narrows the rail
      const sign = name === 'layers' ? 1 : -1;
      const delta = { ArrowLeft: -step * sign, ArrowRight: step * sign }[e.key];
      if (delta === undefined) return;
      e.preventDefault();
      set(name, current(name) + delta);
      store(widths);
    });
  });
}
