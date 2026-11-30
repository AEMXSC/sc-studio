import { test } from 'node:test';
import assert from 'node:assert/strict';

// live.js imports the SDK from da.live; only the URL helper is under test, so it's read as text
const { readFile } = await import('node:fs/promises');
const src = await readFile(new URL('../live.js', import.meta.url), 'utf8');
// from the ref helper to the live form (or the model cache, where one sits before it)
const end = ['// Models read in the last few seconds', 'export async function startLiveForm']
  .map((s) => src.indexOf(s)).filter((i) => i > 0);
const fn = src.slice(src.indexOf('function studioRef'), Math.min(...end));
// eslint-disable-next-line no-new-func
const { studioRecordUrl, studioPageUrl } = new Function(`${fn.replaceAll('export ', '')}; return { studioRecordUrl, studioPageUrl };`)();

test('Open goes to the record in Studio, on the code Studio runs now, in the live form', () => {
  const at = (host) => studioRecordUrl('aemxsc', 'wknd-adventures', '/wknd-next/adventures/x', host);
  assert.equal(at('localhost'), 'https://da.live/app/aemxsc/sc-studio/studio?ref=local&form=live#/aemxsc/wknd-adventures/wknd-next/adventures/x');
  assert.equal(at('main--sc-studio--aemxsc.aem.live'), 'https://da.live/app/aemxsc/sc-studio/studio?form=live#/aemxsc/wknd-adventures/wknd-next/adventures/x');
  assert.equal(at('feat-x--sc-studio--aemxsc.aem.page'), 'https://da.live/app/aemxsc/sc-studio/studio?ref=feat-x&form=live#/aemxsc/wknd-adventures/wknd-next/adventures/x');
});

test('Open record carries the app page it came from, for View on page', () => {
  assert.equal(
    studioRecordUrl('aemxsc', 'wknd-adventures', '/wknd-next/alerts/a', 'main--sc-studio--aemxsc.aem.live', { from: 'https://wknd-next-sc.vercel.app/?persona=x' }),
    'https://da.live/app/aemxsc/sc-studio/studio?form=live&from=https%3A%2F%2Fwknd-next-sc.vercel.app%2F%3Fpersona%3Dx#/aemxsc/wknd-adventures/wknd-next/alerts/a',
  );
});

test('View on page opens the app in page mode with the record in the rail', () => {
  assert.equal(
    studioPageUrl('https://wknd-next-sc.vercel.app/', '/wknd-next/alerts/a', 'feat-x--sc-studio--aemxsc.aem.page'),
    'https://da.live/app/aemxsc/sc-studio/studio?ref=feat-x&app=https%3A%2F%2Fwknd-next-sc.vercel.app%2F&record=%2Fwknd-next%2Falerts%2Fa',
  );
  assert.ok(!studioPageUrl('https://a.example/', '/x', 'localhost').includes('#'), 'no record hash: Studio opens in page mode');
});
