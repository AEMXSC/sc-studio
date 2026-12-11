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
 * Page mode's Send: every record on the page, through the `sc-send` element (ui/send), which
 * draws Experience Workspace's Send with a records list added. This feeds it each record's last
 * save in Experience Workspace (its folder list) and AEM's preview and live times, and sends the
 * chosen records: each is previewed (and, for Live, published) through the AEM admin API,
 * keeping a version first when publishing, as SC Editor does.
 */
import { toast } from '../shared/toast.js';
import versionApi, { isSourceBus } from '../../adapters/version-api.js';
import { aemAdminUrl } from '../../core/model/record-helpers.js';
import '../send/send.js';

const DA_ADMIN = 'https://admin.da.live';

const $ = (id) => document.getElementById(id);
const time = (date) => (date ? new Date(date).getTime() : 0);
const records = (n) => `${n} ${n === 1 ? 'record' : 'records'}`;

/**
 * @param {object} options
 * @param {HTMLElement} options.el the page's `sc-send`
 * @param {() => {org: string, site: string, records: {path: string, label: string}[]}} options.page
 * @param {(url: string, opts?: object) => Promise<Response>} options.daFetch
 * @param {string} options.token
 * @param {() => Promise<string[]>} options.beforePublish waits for pending saves; returns
 *   the paths that can't be published yet (validation errors)
 * @param {() => void} options.afterPublish
 */
export default function wirePublish({
  el, page, daFetch, token, beforePublish, afterPublish,
}) {
  const admin = async (route, org, site, path, method = 'GET') => daFetch(aemAdminUrl(route, { org, site, path }, await isSourceBus(daFetch, org, site)), {
    method, headers: { 'x-content-source-authorization': `Bearer ${token}` },
  });

  /** Each record's last save in Experience Workspace, and its preview and live times. */
  async function items() {
    const { org, site, records: onPage } = page();
    const folders = [...new Set(onPage.map(({ path }) => path.slice(0, path.lastIndexOf('/'))))];
    const lists = await Promise.all(folders.map(async (folder) => {
      const resp = await daFetch(`${DA_ADMIN}/list/${org}/${site}${folder}`, { cache: 'no-store' }).catch(() => null);
      return [folder, resp?.ok ? await resp.json() : []];
    }));
    const listed = Object.fromEntries(lists);
    return Promise.all(onPage.map(async ({ path, label }) => {
      const folder = path.slice(0, path.lastIndexOf('/'));
      const name = path.slice(folder.length + 1);
      const edited = time(listed[folder]?.find((i) => i.name === name && i.ext === 'html')?.lastModified);
      const resp = await admin('status', org, site, path).catch(() => null);
      const status = resp?.ok ? await resp.json() : {};
      return {
        path, label, edited, preview: status.preview?.lastModified, live: status.live?.lastModified,
      };
    }));
  }

  /** Sends the chosen records; resolves `{ ok, error? }` for the element's dialog. */
  async function send(target, paths = []) {
    const { org, site } = page();
    const blocked = new Set(await beforePublish());
    const ready = paths.filter((path) => !blocked.has(path));
    const steps = target === 'live' ? ['preview', 'live'] : ['preview'];
    const results = await Promise.all(ready.map(async (path) => {
      try {
        // as SC Editor does: publishing keeps a version to compare and restore (best effort).
        // First, as a DA version moves the record's last-saved time past its preview and live
        if (target === 'live') {
          await versionApi({
            org, site, path, daFetch,
          }).create('Published').catch(() => null);
        }
        // eslint-disable-next-line no-restricted-syntax
        for (const route of steps) {
          // eslint-disable-next-line no-await-in-loop
          const resp = await admin(route, org, site, path, 'POST');
          if (!resp.ok) return false;
        }
        return true;
      } catch {
        return false;
      }
    }));
    afterPublish();
    const failed = results.filter((ok) => !ok).length;
    const where = target === 'live' ? 'published' : 'previewed';
    if (blocked.size) return { ok: false, error: `Fix the highlighted fields first: ${records(blocked.size)} of ${paths.length} weren't ${where}.` };
    if (failed) return { ok: false, error: `${failed} of ${records(paths.length)} couldn't be ${where}. Try again.` };
    toast(`${records(ready.length)} ${where}`, 'success');
    return { ok: true };
  }

  el.source = { status: async () => null, items, send };
  $('toast-close').addEventListener('click', () => { $('toast').hidden = true; });
}
