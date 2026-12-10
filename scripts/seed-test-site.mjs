#!/usr/bin/env node
/*
 * Seeds an Experience Workspace site with the page builder's test model and records
 * (test/fixtures/page-builder), so anyone can open a page built from sections in SC Studio:
 *   - the model, at /.da/forms/schemas/<name>.html, as Experience Workspace stores models
 *   - each record, at /<folder>/<name>.html, written with the SDK's convertJsonToHtml
 *
 *   node scripts/seed-test-site.mjs --site aemxsc/sc-studio-test            # dry run
 *   node scripts/seed-test-site.mjs --site aemxsc/sc-studio-test --apply    # write
 *
 * Token: DA_TOKEN, else ~/.aem/da-token.json (npx github:adobe-rnd/da-auth-helper token).
 * Existing files at those paths are overwritten; nothing else on the site is touched.
 */
import { readFile, readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertJsonToHtml } from '../tools/deps/da-sc-sdk/dist/index.js';

const DA_ADMIN = 'https://admin.da.live';
const FIXTURES = fileURLToPath(new URL('../test/fixtures/page-builder/', import.meta.url));

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function loadToken() {
  if (process.env.DA_TOKEN) return process.env.DA_TOKEN;
  const cached = JSON.parse(await readFile(join(homedir(), '.aem/da-token.json'), 'utf8').catch(() => '{}'));
  if (cached.access_token && !(cached.expires_at < Date.now())) return cached.access_token;
  throw new Error('No valid IMS token. Run: npx github:adobe-rnd/da-auth-helper token');
}

/** The files to write: [site path, HTML] for the model and every record. */
// eslint-disable-next-line import/prefer-default-export -- named, as the CLI's own entry
export async function plan() {
  const files = [];
  const schemaFiles = (await readdir(FIXTURES)).filter((f) => f.endsWith('.schema.json'));
  await Promise.all(schemaFiles.map(async (file) => {
    const json = (await readFile(join(FIXTURES, file), 'utf8')).trim();
    JSON.parse(json); // fail fast on a malformed model
    const html = `<body><header></header><main><div><pre><code>${escapeHtml(json)}</code></pre></div></main><footer></footer></body>`;
    files.push([`/.da/forms/schemas/${basename(file, '.schema.json')}.html`, html]);
  }));
  const root = join(FIXTURES, 'records');
  const folders = (await readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory());
  await Promise.all(folders.map(async ({ name: folder }) => {
    const records = (await readdir(join(root, folder))).filter((f) => f.endsWith('.json'));
    await Promise.all(records.map(async (file) => {
      const json = JSON.parse(await readFile(join(root, folder, file), 'utf8'));
      const { html, error } = convertJsonToHtml({ json });
      if (error) throw new Error(`${folder}/${file}: ${error}`);
      files.push([`/${folder}/${basename(file, '.json')}.html`, html]);
    }));
  }));
  return files.sort(([a], [b]) => a.localeCompare(b));
}

async function main() {
  const args = process.argv.slice(2);
  const site = args[args.indexOf('--site') + 1] ?? '';
  if (!args.includes('--site') || !/^[a-z0-9-]+\/[a-z0-9-]+$/.test(site)) {
    throw new Error('Usage: node scripts/seed-test-site.mjs --site <org>/<site> [--apply]');
  }
  const apply = args.includes('--apply');
  const files = await plan();
  const token = apply ? await loadToken() : '';
  const results = await Promise.all(files.map(async ([path, html]) => {
    if (!apply) return `would write ${site}${path}`;
    const body = new FormData();
    body.append('data', new Blob([html], { type: 'text/html' }));
    const resp = await fetch(`${DA_ADMIN}/source/${site}${path}`, {
      method: 'POST', headers: { Authorization: `Bearer ${token}` }, body,
    });
    if (!resp.ok) throw new Error(`${path}: ${resp.status} ${resp.headers.get('x-error') ?? ''}`.trim());
    return `wrote ${site}${path} (${resp.status})`;
  }));
  // eslint-disable-next-line no-console
  console.log([...results, apply ? '' : '\nDry run: add --apply to write.'].join('\n'));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error.message);
    process.exit(1);
  });
}
