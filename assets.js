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
 * Image fields in page mode, like Universal Editor's: a card with the image's thumbnail
 * and name, and ✕ to remove it. "+ Add" offers the same two sources as EW's form:
 * - Upload from computer, into the record's own DA media folder;
 * - AEM Assets: Adobe's Assets Selector, the one EW and Universal Editor open (Content
 *   Advisor included), on the site's repository (aem.repositoryId in its DA config).
 *   A pick stores the delivery URL resolved by da.live's own helpers, as EW does.
 * Clicking the card reopens AEM Assets in the image's folder, as Universal Editor does.
 */
// eslint-disable-next-line import/no-unresolved
import { resolveAssetSelection } from 'https://da.live/nx2/utils/aem-assets/selection.js';
// eslint-disable-next-line import/no-unresolved
import { buildAssetSelectorProps } from 'https://da.live/nx2/utils/aem-assets/selector-props.js';
// eslint-disable-next-line import/no-unresolved
import { createImagesOnlyFilterSchema } from 'https://da.live/nx2/utils/aem-assets/filter-schema.js';
import { isImageField, damFolder, fileName } from './core/model/assets.js';
import { isSourceBus } from './adapters/version-api.js';

const DA_ADMIN = 'https://admin.da.live';
const SELECTOR_URL = 'https://experience.adobe.com/solutions/CQ-assets-selectors/static-assets/resources/assets-selectors.js';
let selectorLoad;
function loadSelector() {
  selectorLoad ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: SELECTOR_URL });
    script.onload = () => resolve(window.PureJSSelectors);
    script.onerror = () => {
      selectorLoad = null;
      script.remove();
      reject(new Error('The AEM Assets selector could not be loaded.'));
    };
    document.head.append(script);
  });
  return selectorLoad;
}

/**
 * Uploads an image into the record's own DA media folder (<folder>/.<record>/<file>), the
 * place EW's form and Canvas put uploads. Preview and publish copy it to the media bus.
 */
async function uploadImage({ file, doc, daFetch }) {
  if (!file?.type?.startsWith('image/')) return { error: 'Choose an image file.' };
  if (/[/\\?#]|^\.{1,2}$/.test(file.name)) return { error: 'That file name can\'t be used. Rename the file and try again.' };
  const parent = doc.path.slice(0, doc.path.lastIndexOf('/'));
  const record = doc.path.slice(parent.length + 1);
  const body = new FormData();
  body.append('data', file);
  const resp = await daFetch(`${DA_ADMIN}/source/${doc.org}/${doc.site}${parent}/.${record}/${encodeURIComponent(file.name)}`, {
    method: 'POST', body,
  });
  if (!resp.ok) return { error: `The upload failed (${resp.status}). Try again.` };
  const href = (await resp.json().catch(() => null))?.source?.contentUrl;
  return href ? { href } : { error: 'The upload didn\'t return the file\'s address.' };
}

/**
 * Opens the selector in a dialog. Resolves with { href, alt, name }, { error }, or null when
 * closed. `imagesOnly` (the default) limits it to images, as an image field needs.
 */
async function chooseImage(repoConfig, token, folder, { imagesOnly = true } = {}) {
  const selectors = await loadSelector();
  if (typeof selectors?.renderAssetSelector !== 'function') return { error: 'The AEM Assets selector could not be loaded.' };
  const dialog = Object.assign(document.createElement('dialog'), { className: 'picker' });
  dialog.setAttribute('aria-label', 'Choose an image from AEM Assets');
  const close = Object.assign(document.createElement('button'), { type: 'button', className: 'ghost', textContent: 'Close' });
  const container = Object.assign(document.createElement('div'), { className: 'picker-body' });
  dialog.append(close, container);
  document.body.append(dialog);
  dialog.showModal();
  return new Promise((resolve) => {
    const finish = (result) => {
      dialog.close();
      dialog.remove();
      resolve(result);
    };
    close.addEventListener('click', () => finish(null));
    dialog.addEventListener('cancel', () => finish(null));
    const props = buildAssetSelectorProps({
      imsToken: token,
      repoConfig,
      filterSchema: imagesOnly ? createImagesOnlyFilterSchema() : undefined,
      onClose: () => finish(null),
      handleSelection: ([asset] = []) => {
        if (!asset) return finish(null);
        const {
          href, alt, isImage, error,
        } = resolveAssetSelection({ asset, repoConfig });
        if (error) return finish({ error });
        if (imagesOnly && !isImage) return finish({ error: 'Only images can be chosen here.' });
        return finish({ href, alt, name: asset.name });
      },
    });
    // open where the current image lives (the selector takes a path on author tiers)
    if (folder && repoConfig.tierType === 'author') props.path = folder;
    selectors.renderAssetSelector(container, props);
  });
}

const button = (className, text, label) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', className, textContent: text });
  if (label) b.setAttribute('aria-label', label);
  return b;
};

/**
 * The image sources for a record, signed in with Studio's token, for Experience Workspace's
 * form (ui/form): `upload(file)` into the record's media, `aem(folder, { imagesOnly })` (AEM
 * Assets, when the site has a repository) and `postMedia(path, file)`, the upload EW's own
 * uploader makes (a DA source path, /org/site/…), and `login()`: the cookies that let the
 * browser show the site's media, as EW's form sets them (content.da.live for DA uploads, the
 * site's preview.da.live for media bus paths). The choosers resolve with { href, alt },
 * { error } or null.
 */
/** The site's live preview, where EW's form shows media bus images (da-live getLivePreviewUrl). */
export const livePreviewOrigin = ({ org, site }) => `https://main--${site}--${org}.preview.da.live`;

export function imageSource({
  repoConfig, token, doc, daFetch,
}) {
  return {
    upload: (file) => uploadImage({ file, doc, daFetch }),
    aem: repoConfig ? (folder, options) => chooseImage(repoConfig, token, folder, options) : null,
    login: () => Promise.all([
      `https://content.da.live/${doc.org}/${doc.site}/.gimme_cookie`,
      `${livePreviewOrigin(doc)}/gimme_cookie`,
    ].map((url) => fetch(url, { credentials: 'include', headers: { Authorization: `Bearer ${token}` } })
      .catch(() => null))),
    // as nx2's source.uploadMedia: Helix 6 sites upload to the media bus and keep a path
    // relative to the page (./media_…); other sites store the file in DA
    postMedia: async (fullPath, file) => {
      const [, org, site, ...rest] = fullPath.split('/');
      if (await isSourceBus(daFetch, org, site)) {
        const resp = await daFetch(`https://api.aem.live/${org}/sites/${site}/media/${rest.join('/')}`, {
          method: 'POST', body: file, headers: { 'content-type': file.type || 'application/octet-stream' },
        });
        if (!resp.ok) return resp;
        const { uri } = await resp.json();
        const page = `https://main--${site}--${org}.aem.page/`;
        const contentUrl = uri?.startsWith(page) ? `./${uri.slice(page.length)}` : uri;
        return new Response(JSON.stringify({ source: { contentUrl } }), { status: 200 });
      }
      const body = new FormData();
      body.append('data', file);
      return daFetch(`${DA_ADMIN}/source${fullPath}`, { method: 'POST', body });
    },
  };
}

let cardCount = 0;

/**
 * Turns each image field of a freshly drawn form into a card, as in Universal Editor and
 * EW's form: "+ Add" offers Upload (into the record's DA media) and AEM Assets (Content
 * Advisor); clicking the card reopens AEM Assets where the image lives.
 * `setField(pointer, value)` changes the record; `status(text)` reports a problem.
 */
export function imageCards(form, {
  setField, repoConfig, token, status, doc, daFetch,
}) {
  form.querySelectorAll('input[data-pointer]').forEach((input) => {
    const key = input.dataset.pointer.split('/').pop();
    // by name ("image", "photo"…), or marked an asset by the schema (annotations.js)
    if (!(isImageField(key) || input.dataset.asset === 'true') || input.type === 'checkbox' || input.closest('.field')?.querySelector('.asset-card')) return;
    cardCount += 1;
    const card = Object.assign(document.createElement('div'), { className: 'asset-card' });
    const file = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', hidden: true });
    const menu = Object.assign(document.createElement('div'), { className: 'menu' });
    menu.popover = 'auto';
    menu.style.setProperty('position-anchor', `--asset-${cardCount}`);
    card.style.setProperty('anchor-name', `--asset-${cardCount}`);

    const set = (pick) => {
      input.value = pick.href;
      setField(input.dataset.pointer, pick.href);
      // the alt text beside it: imageAlt for image, or alt inside David's Image object (src, alt)
      const siblingAlt = input.dataset.pointer.endsWith('/src') ? `${input.dataset.pointer.slice(0, -4)}/alt` : null;
      const alt = form.querySelector(`[data-pointer="${CSS.escape(`${input.dataset.pointer}Alt`)}"]`)
        ?? (siblingAlt && form.querySelector(`[data-pointer="${CSS.escape(siblingAlt)}"]`));
      if (alt && !alt.value && pick.alt) {
        alt.value = pick.alt;
        setField(alt.dataset.pointer, pick.alt);
      }
      draw(); // eslint-disable-line no-use-before-define
    };
    const take = async (choose) => {
      try {
        const pick = await choose();
        if (pick?.error) status(pick.error);
        if (pick?.href) set(pick);
      } catch (error) {
        status(error.message);
      }
    };
    const fromAem = () => take(() => chooseImage(repoConfig, token, damFolder(input.value)));
    file.addEventListener('change', () => {
      const [chosen] = file.files;
      file.value = '';
      if (chosen) take(() => uploadImage({ file: chosen, doc, daFetch }));
    });

    const upload = button('', 'Upload from computer');
    upload.addEventListener('click', () => { menu.hidePopover(); file.click(); });
    const aem = button('', 'AEM Assets');
    aem.addEventListener('click', () => { menu.hidePopover(); fromAem(); });
    menu.append(upload, ...(repoConfig ? [aem] : []));

    function draw() {
      const url = input.value.trim();
      card.replaceChildren(file, menu);
      if (!url) {
        const plus = button('asset-add', '+ Add');
        plus.addEventListener('click', () => menu.showPopover());
        card.append(plus);
        return;
      }
      // clicking the image, like Universal Editor: AEM Assets where it lives, else replace it
      const open = button('asset-open', '', `Change the image ${fileName(url)}`);
      open.append(
        Object.assign(document.createElement('img'), { className: 'asset-thumb', alt: '', src: url }),
        Object.assign(document.createElement('span'), { className: 'asset-name', textContent: fileName(url), title: url }),
      );
      open.addEventListener('click', () => (repoConfig ? fromAem() : menu.showPopover()));
      const remove = button('icon', '✕', `Remove ${fileName(url)}`);
      remove.title = 'Remove the image';
      remove.addEventListener('click', () => set({ href: '' }));
      card.append(open, remove);
    }
    input.hidden = true; // the card shows the value; the URL input stays the form's source of truth
    input.addEventListener('input', draw);
    input.before(card);
    draw();
  });
}
