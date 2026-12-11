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
 * Adapted from Frescopa Studio (scdemos/demo tools/frescopa-studio, Apache-2.0),
 * by Kunwar Saluja: the fragment picker, parameterized by org and site.
 *
 * Fields the schema marks "format": "fragment" (a string holding a path such as
 * /fragments/x) get a Choose button that opens the AEM Apps fragment picker:
 * https://github.com/adobe-rnd/aem-apps/tree/main/tools/plugins/fragments
 * It is hosted the way DA's library hosts plugins, so it receives the author's DA
 * token. That is a trust decision: the picker's code is served from adobe-rnd/aem-apps.
 */
const FRAGMENT_PICKER = new URL('https://main--aem-apps--adobe-rnd.aem.live/tools/plugins/fragments/fragments.html');

/** The path of the fragment link the picker sends, if it's a page on this site. */
function fragmentPath(html, { org, site }) {
  const href = new DOMParser().parseFromString(String(html), 'text/html').querySelector('a[href]')?.getAttribute('href');
  try {
    const url = new URL(href);
    return url.origin === `https://main--${site}--${org}.aem.page` && /^\/[^/]/.test(url.pathname) ? url.pathname : null;
  } catch {
    return null;
  }
}

/** Opens the picker in a dialog. Resolves with the chosen fragment's path, or null. */
export function chooseFragment(title, doc, token) {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    // no allow-top-navigation: the picker can't move the DA tab elsewhere
    frame.sandbox = 'allow-scripts allow-same-origin allow-popups allow-forms';
    frame.referrerPolicy = 'no-referrer';
    frame.src = FRAGMENT_PICKER.href;
    frame.title = title;
    const close = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost', textContent: 'Close' });
    const dialog = document.createElement('dialog');
    dialog.className = 'picker';
    dialog.setAttribute('aria-label', title);
    dialog.append(close, frame);

    let path = null;
    const finish = () => {
      dialog.close();
      dialog.remove();
      resolve(path);
    };
    close.addEventListener('click', finish);
    dialog.addEventListener('cancel', finish);
    frame.addEventListener('load', () => {
      const channel = new MessageChannel();
      channel.port1.onmessage = ({ data }) => {
        if (data?.action === 'sendHTML') path = fragmentPath(data.details, doc);
        if (data?.action === 'closeLibrary') finish();
      };
      frame.contentWindow.postMessage({
        ready: true, context: { org: doc.org, repo: doc.site, path: doc.path }, token,
      }, FRAGMENT_PICKER.origin, [channel.port2]);
    }, { once: true });

    document.body.append(dialog);
    dialog.showModal();
  });
}

/** A form decorator that adds a Choose button next to each fragment field. */
export function addPickers(engine, patterns, doc, token) {
  return (form) => form.querySelectorAll('input[data-pointer]').forEach((input) => {
    const { pointer, label } = input.dataset;
    if (!patterns.some((pattern) => pattern.test(pointer))) return;
    const button = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost', textContent: 'Choose' });
    button.setAttribute('aria-label', `Choose: ${label}`);
    button.addEventListener('click', async () => {
      const path = await chooseFragment(`Choose a fragment: ${label}`, doc, token);
      if (!path) return;
      input.value = path;
      engine.setField(pointer, path);
      input.focus();
    });
    const row = Object.assign(document.createElement('div'), { className: 'field-row' });
    input.replaceWith(row);
    row.append(input, button);
  });
}
