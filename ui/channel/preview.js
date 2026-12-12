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
 * Record mode's channel preview: the app or page the record is shown in, in a device frame; the
 * record's unsaved draft sent to it as it is typed; and a watch that refreshes it when a
 * Preview or Publish lands.
 *
 * Live drafts use the same messages as Frescopa Studio, so an app built for either Studio works
 * in both:
 *   app -> Studio  { type: 'structured-content-ready' }
 *   Studio -> app  { type: 'structured-content', org, site, path, data }
 * Sent only with the live form and on the Preview tier, and only to the channel's own origin. An
 * app that doesn't listen still updates after Preview.
 */
import { studioPageUrl } from '../../adapters/shell.js';
import { readServed, reindexPath } from '../../adapters/channel-feed.js';
import { DEVICES, fillChannel } from '../../core/model/channels.js';

const $ = (id) => document.getElementById(id);
const WATCH_MS = 4000;
const DRAFT_MS = 250;

/**
 * @param {{ doc: { org: string, site: string, path: string }, token: string }} ctx the record
 */
export default function createChannelPreview({ doc, token }) {
  let channels = [];
  let tier = 'preview';
  let draft = null; // () => the live form's current data, once it has started
  let draftTimer;
  let switcher = null; // record mode's header (ui/switcher/switcher.js), with the live form
  const sharedDrafts = new Map(); // referenced records edited in the rail: path -> data
  const seen = { preview: undefined, live: undefined };

  const channelOnScreen = () => channels[$('header').channel];

  function setStatus(text, kind = '') {
    Object.assign($('header'), { status: text, statusKind: kind });
  }

  function fitDevice() {
    const ch = channelOnScreen();
    if (!ch) return;
    const { device } = ch; // each channel row names its device
    const wrap = $('device-wrap').getBoundingClientRect();
    const el = $('device');
    const { w, h } = DEVICES[device];
    const scale = Math.min((wrap.width - 32) / w, (wrap.height - 32) / h, 1);
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    el.style.transform = `scale(${scale})`;
    el.dataset.device = device;
  }

  /** Open in visual editor: the app page the record was opened from, else the channel on screen. */
  function pageLink() {
    if (!switcher) return;
    const from = new URLSearchParams(window.location.search).get('from') ?? '';
    const ch = channelOnScreen();
    let app = '';
    if (/^https?:\/\//.test(from)) app = from;
    else if (ch) app = fillChannel(ch.url, doc, 'preview');
    switcher.setPageLink(app ? studioPageUrl(app, doc.path) : '');
  }

  function render() {
    const ch = channelOnScreen();
    if (!ch) return;
    const src = fillChannel(ch.url, doc, tier);
    $('header').openHref = src;
    // Cache-bust so a refresh after Send never shows a stale page.
    const url = new URL(src);
    url.searchParams.set('studio', Date.now().toString(36));
    $('preview-frame').src = url.href;
    fitDevice();
    pageLink();
  }

  /** A draft message to the channel's frame, only on the Preview tier and to its own origin. */
  function postDraft(path, data) {
    const frame = $('preview-frame');
    if (tier !== 'preview' || !frame.src) return;
    frame.contentWindow?.postMessage({
      type: 'structured-content', org: doc.org, site: doc.site, path, data,
    }, new URL(frame.src).origin);
  }

  function sendDraft() {
    if (draft) postDraft(doc.path, draft());
  }

  function queueDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(sendDraft, DRAFT_MS);
  }

  /** A referenced record edited in the rail: the channel shows it as it is typed. */
  function sharedDraft(path, data) {
    sharedDrafts.set(path, data);
    postDraft(path, data);
  }

  const reindex = (t, path = doc.path) => reindexPath(doc, token, t, path);

  /**
   * Watch the record: when a preview or publish lands, refresh the channel. Reads the record
   * from the delivery for the tier on screen. On a change it reindexes that path (so brand-new
   * records also appear in channel queries) and reloads the preview.
   */
  async function watch() {
    const t = tier;
    try {
      const body = await readServed(doc, t);
      const before = seen[t];
      seen[t] = body;
      if (before === undefined || before === body) return;
      setStatus(`${t === 'live' ? 'Live' : 'Draft'} change detected, updating channel…`);
      await reindex(t).catch((error) => {
        // eslint-disable-next-line no-console
        console.warn('channel preview: reindex failed, channel may lag', error);
      });
      render();
      setStatus(`Updated ${new Date().toLocaleTimeString()} · watching for changes`, 'ok');
    } catch (error) {
      // eslint-disable-next-line no-console
      console.warn('channel preview: watch failed', error);
    }
  }

  /** The header's channel and tier, the app saying it is ready for drafts, and the frame's size. */
  function wire() {
    const header = $('header');
    header.addEventListener('channel', render);
    header.addEventListener('reload', render);
    header.addEventListener('tier', (e) => {
      tier = e.detail.tier;
      render();
    });
    window.addEventListener('message', (e) => {
      if (e.source !== $('preview-frame').contentWindow) return;
      if (e.data?.type === 'structured-content-ready') {
        sendDraft();
        sharedDrafts.forEach((data, path) => postDraft(path, data));
      }
    });
    new ResizeObserver(fitDevice).observe($('device-wrap'));
  }

  return {
    wire,
    setStatus,
    queueDraft,
    sharedDraft,
    reindex,
    watch,
    pageLink,
    setDraft: (read) => { draft = read; },
    setSwitcher: (header) => { switcher = header; },
    /** The channels the sheet gives this record, shown in the header, the first on screen. */
    setChannels(list) {
      channels = list;
      Object.assign($('header'), { channels: list.map((c) => c.label), channel: 0 });
    },
    /** Shows the channel and keeps watching the record for a Preview or Publish. */
    start() {
      render();
      watch();
      setInterval(watch, WATCH_MS);
    },
  };
}
