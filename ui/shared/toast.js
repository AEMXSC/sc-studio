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
 * What Preview and Publish show while they work and when they're done, in both editors:
 * the button pulses with "Publishing…", then flashes "✓ Published" (or goes back on failure),
 * and a toast at the bottom confirms it or says what went wrong.
 */
const TOAST_MS = 5000;
const DONE_MS = 1800;
const ICONS = {
  success: '<circle cx="12" cy="12" r="9"/><path d="M7.5 12.5l3 3 6-6.5"/>',
  error: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
};

/** Shows the toast at the bottom: kind is 'success', 'error' or 'info'. */
export function toast(text, kind = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  document.getElementById('toast-text').textContent = text;
  const icon = el.querySelector('svg');
  if (icon) icon.innerHTML = ICONS[kind] ?? ICONS.info;
  el.className = `toast ${kind}`;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, TOAST_MS);
}

/**
 * Marks a button as working ("Publishing…" with a pulsing light) until the returned function
 * is called: done(true, '✓ Published') flashes the result, done(false) puts the button back.
 */
export function busy(button, label) {
  if (!button) return () => {};
  clearTimeout(button.scDoneTimer);
  // the button's own content (its label, and an icon if it has one), put back when done
  const original = button.scOriginal ?? button.innerHTML;
  button.scOriginal = original;
  const restore = () => { button.innerHTML = original; };
  button.classList.remove('is-done');
  button.classList.add('is-busy');
  button.setAttribute('aria-busy', 'true');
  button.textContent = label;
  return (ok, doneLabel) => {
    button.classList.remove('is-busy');
    button.removeAttribute('aria-busy');
    if (!ok || !doneLabel) {
      restore();
      return;
    }
    button.textContent = doneLabel;
    button.classList.add('is-done');
    button.scDoneTimer = setTimeout(() => {
      button.classList.remove('is-done');
      restore();
    }, DONE_MS);
  };
}
