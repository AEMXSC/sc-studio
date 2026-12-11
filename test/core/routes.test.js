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
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  studioRecordUrl, studioPageUrl, ewOrigin, schemaEditorUrl,
} from '../../core/routes.js';

test('Open goes to the record in Studio, on the code Studio runs now, in the live form', () => {
  const at = (host) => studioRecordUrl('aemxsc', 'wknd-adventures', '/wknd-next/adventures/x', host);
  assert.equal(at('localhost'), 'https://author.aem.live/app/aemxsc/sc-studio/studio?ref=local#/aemxsc/wknd-adventures/wknd-next/adventures/x');
  assert.equal(at('main--sc-studio--aemxsc.aem.live'), 'https://author.aem.live/app/aemxsc/sc-studio/studio#/aemxsc/wknd-adventures/wknd-next/adventures/x');
  assert.equal(at('feat-x--sc-studio--aemxsc.aem.page'), 'https://author.aem.live/app/aemxsc/sc-studio/studio?ref=feat-x#/aemxsc/wknd-adventures/wknd-next/adventures/x');
});

test('Open record carries the app page it came from, for View on page', () => {
  assert.equal(
    studioRecordUrl('aemxsc', 'wknd-adventures', '/wknd-next/alerts/a', 'main--sc-studio--aemxsc.aem.live', { from: 'https://wknd-next-sc.vercel.app/?persona=x' }),
    'https://author.aem.live/app/aemxsc/sc-studio/studio?from=https%3A%2F%2Fwknd-next-sc.vercel.app%2F%3Fpersona%3Dx#/aemxsc/wknd-adventures/wknd-next/alerts/a',
  );
});

test('View on page opens the app in page mode with the record in the rail', () => {
  assert.equal(
    studioPageUrl('https://wknd-next-sc.vercel.app/', '/wknd-next/alerts/a', 'feat-x--sc-studio--aemxsc.aem.page'),
    'https://author.aem.live/app/aemxsc/sc-studio/studio?ref=feat-x&app=https%3A%2F%2Fwknd-next-sc.vercel.app%2F&record=%2Fwknd-next%2Falerts%2Fa',
  );
  assert.ok(!studioPageUrl('https://a.example/', '/x', 'localhost').includes('#'), 'no record hash: Studio opens in page mode');
  assert.match(studioPageUrl('https://a.example/', '/x', 'localhost', 'https://da.live', { form: 'ew' }), /[?&]form=ew&app=/, 'a form being tried carries over');
  assert.match(studioRecordUrl('o', 's', '/x', 'localhost', { ew: 'https://da.live', form: 'ew' }), /[?&]form=ew#\/o\/s\/x$/);
});

test('Links go back to the Experience Workspace host that frames Studio', () => {
  assert.equal(ewOrigin(['https://author.aem.live']), 'https://author.aem.live');
  assert.equal(ewOrigin(['https://da.live']), 'https://da.live');
  assert.equal(ewOrigin([], 'https://author.aem.live/app/aemxsc/sc-studio/studio'), 'https://author.aem.live', 'referrer when there are no ancestors (Firefox)');
  assert.equal(ewOrigin(['https://evil.example'], 'https://evil.example/'), 'https://author.aem.live', 'only EW hosts, else author.aem.live');
  assert.equal(ewOrigin([], 'not a url'), 'https://author.aem.live');
  assert.equal(ewOrigin(), 'https://author.aem.live', 'no browser: author.aem.live');
});

test('Record and page links use the EW host they are given', () => {
  const ew = 'https://author.aem.live';
  assert.equal(
    studioRecordUrl('aemxsc', 'wknd-adventures', '/wknd-next/adventures/x', 'main--sc-studio--aemxsc.aem.live', { ew }),
    'https://author.aem.live/app/aemxsc/sc-studio/studio#/aemxsc/wknd-adventures/wknd-next/adventures/x',
  );
  assert.ok(studioPageUrl('https://a.example/', '/x', 'localhost', ew).startsWith('https://author.aem.live/app/aemxsc/sc-studio/studio?ref=local&'));
});

test('Edit model opens the model in Experience Workspace\'s schema editor, on the same host', () => {
  assert.equal(
    schemaEditorUrl('aemxsc', 'wknd-adventures', 'wknd-hero', 'https://da.live'),
    'https://da.live/app/adobe-rnd/aem-apps/tools/apps/schema-editor/schema-editor#/aemxsc/wknd-adventures/schemas/wknd-hero',
  );
  assert.match(schemaEditorUrl('o', 's', 'a b'), /^https:\/\/author\.aem\.live\/.*#\/o\/s\/schemas\/a%20b$/);
});
