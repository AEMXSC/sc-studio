# AGENTS.md: SC Studio

Instructions for coding agents (Claude Code, GitHub Copilot, Cursor, Codex and others) working with this repo. There are three kinds of task:

- **[Set up an app and its site for SC Studio](#task-set-up-an-app-and-its-site-for-sc-studio).** This is the usual one: the user says something like *"Use AEMXSC/sc-studio to make my app editable for site acme/offers"*.
- **[Make a site's records visual](#task-make-a-sites-records-visual).** The user says something like *"Use AEMXSC/sc-studio to make the records on acme/offers look like real content"*, or their records' preview pages show `x-schema-name`, `title` and the other fields as a list of headings.
- **[Change SC Studio itself](#changing-sc-studio-itself).**

Vocabulary: **Experience Workspace** (EW) is the authoring app at da.live. Call it that when talking to the user; the APIs keep their `da` names (`admin.da.live`, `DA_TOKEN`). A **record** is one structured content item (JSON). A **model** is its JSON Schema, stored at `/.da/forms/schemas/<name>.html` (`<name>.json` on a Helix 6 site, where the source bus keeps JSON).

---

## Task: set up an app and its site for SC Studio

The goal: the user opens `https://da.live/app/aemxsc/sc-studio/studio?app=<their app>` (the **visual editor**), clicks content in their app and edits it in place, and records open in **SC Editor** from Experience Workspace's browse.

### Inputs (ask for any you can't find)

- **The app:** a local folder or repo. It can be any web front end: Next.js, React/Vite, Astro, plain HTML, or an Edge Delivery (EDS) project.
- **The site:** `<org>/<site>` in Experience Workspace. The app's code usually names it, where it fetches `https://sc-api.adobeaem.workers.dev/<tier>/<org>/<site>/query.json` or `https://da-sc.adobeaem.workers.dev/<tier>/<org>/<site>/<path>`.
- **The records folders**, for example `/offers` and `/heroes`. Take them from the record paths the app reads.
- **The app's URL(s)**, deployed and local, for the channels sheet.

### 1. Read the app first

Find where it loads records and which component renders which record and which fields. Note each record's **path** (site-relative, no extension, for example `/offers/spring-sale`) and the field names in the record JSON. Change nothing yet. Tell the user what you found and what you will change.

### 2. Add the site tag and the bridge (once, in the page head)

```html
<meta name="sc:site" content="<org>/<site>">
<script src="https://main--sc-studio--aemxsc.aem.live/bridge.js" defer></script>
```

| App | Where |
|---|---|
| Next.js (app router) | `app/layout.tsx`: `export const metadata = { other: { 'sc:site': '<org>/<site>' } }`, and `<script src="…/bridge.js" defer />` in `<head>`. See `src/app/layout.tsx` in [AEMXSC/wknd-next](https://github.com/AEMXSC/wknd-next). |
| React/Vite, plain HTML | `index.html` `<head>` |
| Astro | the base layout's `<head>` |
| EDS | `head.html`. If the project has a CSP with `nonce="aem"`, add the same nonce to the script tag. See `head.html` in AEMXSC/citizens. |

The bridge is a classic script, not a module, and does nothing unless SC Studio frames the page. Load it on every page, or only in a "structured content" mode if the app has one.

### 3. Mark up what the user can edit (Universal Editor's attributes)

On the element rendered from one record, add `data-content-path`. On each element showing one field of it, add `data-aue-prop`, `data-aue-type` and `data-aue-label`:

```html
<article data-content-path="/offers/spring-sale">
  <h3 data-aue-prop="headline" data-aue-type="text" data-aue-label="Headline">…</h3>
  <div data-aue-prop="body" data-aue-type="richtext" data-aue-label="Body">…</div>
  <img data-aue-prop="image" data-aue-type="media" data-aue-label="Image" src="…">
</article>
```

- `data-content-path` is the record's site-relative path, starting with `/`, with no extension.
- `data-aue-prop` is the field name in the record's `data`. If the app's names differ from the record's, map them once instead of renaming: `<script type="application/json" id="sc-bridge-config">{"props":{"appName":"recordField"}}</script>`.
- Types: `text` (one line, editable in place), `richtext` (long text, editable in place), `media` (an image, edited in Studio's panel). Leave other fields unmarked, including formatted text (`x-semantic-type: rich-text`) and dates: authors edit those in the panel. The bridge writes and reads in-place text as plain paragraphs, so marking a rich-text field would show its HTML tags and an edit would replace its formatting with plain text.
- The same record may appear in several places on a page. Mark each one: they all update together.
- **Images.** Mark the `<img>` itself with `data-aue-type="media"`, so a click selects the image field. A field on the SDK's shared Image stores `{ "src", "alt" }`; an older model's field stores just the URL. Read both, and put `alt` on the `<img>`:
  - `src` is an https URL (AEM Assets or any host) or, for an image uploaded in Studio on a Helix 6 site, a path relative to the site, `./media_1a2b….png`. Resolve a relative one against the site's origin on the tier you read: `https://main--<site>--<org>.aem.page/` for `?tier=preview`, `…aem.live/` for live. Accept https only.
  - Image models name the field `image`, `heroImage` and so on. If the app marks it with another name, map it in `sc-bridge-config`, as for any field.
  - For a worked example, see `src/lib/sc-image.ts` (`imageOf`, `contentBase`) in [AEMXSC/wknd-next](https://github.com/AEMXSC/wknd-next).
- An app already instrumented for Universal Editor needs only `data-content-path` added (or kept) and the `data-aue-prop` names checked against the record.

### 4. Read the preview tier when asked (recommended)

Studio opens the app with `?tier=preview`. When it's there, read records from `…/preview/<org>/<site>/…` instead of `…/live/…`, so authors see previewed changes. Studio sends unsaved drafts to the bridge itself, so the app needs nothing more for live typing. That includes an image: a draft's `{ src, alt }` is shown on the marked `<img>`, and a relative `src` is served from the site's origin. To re-render something computed from a field, listen for `window.addEventListener('sc:draft', (e) => …)`; `e.detail` is `{ path, data }`.

### 5. Write the site's config (with this repo's script)

`scripts/setup-site.mjs` adds the `editor.path` rows (org config) and the `channels` rows (site config). It only adds, backs up both configs first, and checks that nothing else changed. Get the dry run, show it to the user, and run `--apply` only after they say yes.

```bash
git clone --depth 1 https://github.com/AEMXSC/sc-studio   # unless you're already in it
cd sc-studio
npx github:adobe-rnd/da-auth-helper token                  # once: signs in, saves ~/.aem/da-token.json
node scripts/setup-site.mjs --site <org>/<site> --folders offers,heroes \
  --channel "offer|App · offers|https://my-app.vercel.app/?tier={tier}|desktop" \
  --channel "offer|App · offers (local)|http://localhost:3000/?tier={tier}|desktop"
# show the output to the user; after they agree, run the same command with --apply
```

- **Channels:** `schema|label|url|device`. `schema` is the model name (empty means every model). URL tokens: `{tier}`, `{path}`, `{slug}`, `{org}`, `{site}`, `{tld}`. Devices: `phone`, `tablet`, `desktop`, `kiosk`, `car`. The visual editor lets an app edit only when its origin matches a channel `url`. `localhost` is always allowed.
- **Folders:** write them without a leading slash (`offers`). Git Bash on Windows rewrites `/offers` into a Windows path, and the script refuses those.
- **Org config writes need an org admin.** If the save returns 403, give the user the dry-run lines to pass to their admin.
- **Optional metadata** (the Info panel's Metadata tab, for governance): `node scripts/add-metadata.mjs --site <org>/<site>`, dry run first in the same way.

### 6. Check it

1. Run the app locally.
2. Ask the user to open `https://da.live/app/aemxsc/sc-studio/studio?app=http://localhost:<port>/` (signed in to Experience Workspace).
3. The address bar should report **`<org>/<site> · N records on this page`**. Clicking a marked element should open its record on the right, and typing should update the page.
4. Open a record from `https://da.live/#/<org>/<site>/<folder>`. It should open in SC Editor, with the app in the channel preview.

If a record doesn't select, compare its `data-content-path` with the record's path in Experience Workspace. They must match exactly.

### Rules

- Never print, log or commit tokens. The scripts read the token themselves.
- Never change or remove other rows in the org config: it holds every site's routing and the org's permissions. The script only adds; don't hand-edit it.
- Never `POST` to `sc-api…/query.json` (it rebuilds the whole index) without the user's say-so. Apps only `GET` it.
- Don't commit or push the app's changes unless the user asks.

---

## Task: make a site's records visual

The goal: every record has a real page on `aem.page` / `aem.live`, drawn the way its channel shows it (an email looks like an email, an offer like an offer card), instead of a list of field names. That page is also the record's preview in SC Studio, so the same work fixes both. The working example is `aemxsc/frescopa26`: open `https://main--frescopa26--aemxsc.aem.page/roasts/morning-ritual`, and see its `blocks/roast` in [AEMXSC/frescopa26](https://github.com/AEMXSC/frescopa26).

This task is for Edge Delivery (EDS) sites, where the records live in the site's own content. For a separate app (Next.js, React…), use the task above.

### Inputs (ask for any you can't find)

- **The site:** `<org>/<site>` in Experience Workspace, and its **code repo** (the EDS project).
- **The records folders**, for example `/offers`, and the **models** their records use.
- **What each model is for:** the channel that shows it (website card, email, app screen, kiosk). It decides how the block draws the record. If the user doesn't say, propose it from the model's name and fields, and ask.

### 1. Read the records first

1. List the models: `GET https://admin.da.live/list/<org>/<site>/.da/forms/schemas` with `Authorization: Bearer <token>` (the token `da-auth-helper` saves; see the first task, step 5).
2. For each model, open one record's rendered page: `https://main--<site>--<org>.aem.page/<folder>/<record>.plain.html`. A record named `index` is served at its folder: `…/<folder>/.plain.html`, and `…/<folder>/` for the page. Preview it first if it returns 404 (`POST https://admin.hlx.page/preview/<org>/<site>/main/<folder>/<record>`, with both `Authorization: Bearer <token>` and `x-content-source-authorization: Bearer <token>`). You'll see how Experience Workspace renders a record, one row per field (label | value):

   | Block | Is |
   |---|---|
   | `da-form` | bookkeeping: `x-schema-name`, `title` and any other root rows the editor keeps. Not content |
   | `<model>` (e.g. `offer`) | the record itself, named after its model |
   | `<field> <field>-<n>` (e.g. `cta cta-1`) | an object field, or one item of a list of objects. The record's row holds `self://#cta-1` |
   | `<ul><li>` in a cell | a list |

3. Look at the site's own blocks and `styles/styles.css`. The record pages use the site's styles, so a card should look like the site's cards.

Tell the user what you found (models, fields, and how you'll draw each) before writing code.

### 2. Copy the `da-form` block (once)

Copy [`templates/blocks/da-form/`](templates/blocks/da-form/) from this repo's `main` branch (a fresh clone, or GitHub) into the site's `blocks/da-form/`, all three files, unchanged. Replace a `da-form` block the site already has. It:

- removes the bookkeeping rows from the page;
- sets the page title to the record's `title` (the served `<title>` is otherwise the record's first label, such as `x-schema-name`);
- keeps object and list-item blocks (`cta-1`…) from loading as blocks of their own;
- gives the record's block the whole record as JSON, through `sc-record.js`.

### 3. Write one block per model

`blocks/<model>/<model>.js` and `<model>.css`. The block reads the record and draws it:

```js
import { readRecord } from '../da-form/sc-record.js';

export default function decorate(block) {
  const record = readRecord(block); // { headline: '…', cta: { label, url }, items: [{ … }] }
  // build the view from record, then:
  block.replaceChildren(/* … */);
}
```

- **Values** are strings (numbers and booleans too), lists are arrays, objects are objects, and a field on the SDK's shared Image is `{ src, alt }` (`src` is the picture's own `src`, relative to the page, such as `./media_1a2b….webp?width=750&format=webp&optimize=medium`; an older model's image field is just a URL). A link to a block that isn't there is `null`. Rich text keeps its text only.
- **Draw it as its channel shows it.** A website model reuses the site's look. An email model is a 600px column on a plain background, with its subject and preheader on top if the model has them (don't make them up from other fields). An app model is a phone-width screen. The page is a preview of the channel, so make it look like that channel. Leave the site's header and footer unless the user asks to hide them.
- **Sections:** if the record lists its own sections (for example an `order` list naming groups of fields), draw them in that order. The record's `title` is the editor's label for it; it becomes the browser title, not page content.
- **Show what the channel shows; skip bookkeeping** fields such as `sourcePage`, `channel` or `governanceRules`.
- **No fetch:** the record is already on the page.
- Images: render this site's media (`/media_<hash>.jpg` on its own `aem.page`/`aem.live` host) with `createOptimizedPicture` from `scripts/aem.js`, passing the path; any other `https://` URL, including another site's media, as a plain `<img>`. A shared Image's `src` is relative to the page (`./media_….webp?…`), so it is this site's media: pass its path as above. Skip any other value that isn't `https://`. Links: `http(s)://` or a site path only.
- `import … from '../da-form/sc-record.js'` is allowed even where the repo says blocks don't import each other; keep the block's other helpers in the block.
- Follow the repo's conventions (CSS scoped to the block class). Lint the files you add; on a Windows checkout without `.gitattributes`, repo-wide lint may fail on line endings (CRLF), which isn't from your change.

### 4. Check it on a branch

Push a branch (Code Sync deploys it), then open each model's record on `https://<branch>--<site>--<org>.aem.page/<folder>/<record>`. In the host, a `/` in the branch name becomes `-` (`feat/visual` → `feat-visual--<site>--<org>`). The branch is deployed when `curl --compressed https://<branch>--<site>--<org>.aem.page/blocks/<model>/<model>.js` returns your code (it's served gzipped). No field names should show, the title should be the record's, and the console should show no 404 for blocks. Show the user a screenshot of each. Merge only after they agree.

### 5. Open the records in SC Studio, with the page as their preview

With `scripts/setup-site.mjs` (see the first task, step 5): one `--channel` row per model whose URL is the record's own page, plus any app that shows it. Label it `<Channel> · record page`, with the channel's device (`desktop` for a website or email, `phone` for an app). An `index` record previews at its folder.

```bash
node scripts/setup-site.mjs --site <org>/<site> --folders offers \
  --channel "offer|Website · offer page|https://main--{site}--{org}.aem.{tld}{path}|desktop"
# show the output to the user; after they agree, run the same command with --apply
```

Opening a record in Experience Workspace then opens SC Editor, with the record's page beside the form. After **Send → Preview**, the page refreshes within about 4 seconds.

### 6. Optional: update the page as the author types

Add the bridge to the site's `head.html` (see the first task, step 2), and in the block mark the record and its text fields: `block.dataset.contentPath = <record path>` (the record's path in Experience Workspace: `window.location.pathname`, with `index` added when it ends in `/`), and `data-aue-prop` / `data-aue-type` / `data-aue-label` on each element showing a top-level text field. Without this, the page updates after **Send** instead of while typing.

### Rules

- Copy `templates/blocks/da-form/` from this repo, not from another site, so every site gets fixes from one place.
- The served `<title>` and share tags stay the record's first label for crawlers; only the browser's title changes. If record pages shouldn't be found in search, suggest `robots: noindex` for their folders in the site's bulk metadata, and let the user decide.
- The rules of the first task apply: no tokens printed or committed, config by the script only, dry run first.

---

## Changing SC Studio itself

- Taking over mid-stream? [docs/pickup.md](docs/pickup.md) says where things stand and what is next. Read [docs/handoff.md](docs/handoff.md) for what v1 is built on and what is left, and [docs/README.md](docs/README.md) first for the layering rules, the store and the bus. [docs/spec.md](docs/spec.md) is what Studio reads, writes and sends (a contract); [docs/recipes.md](docs/recipes.md) shows how to extend it. Before you commit: `npm test`, `npm run lint`, `npm run license:check`.
- No build step. AEM Code Sync serves `main` as-is at `https://main--sc-studio--aemxsc.aem.live/`, and `https://da.live/app/aemxsc/sc-studio/studio` loads it.
- `npm test` runs the unit tests (`node --test`). Pure logic lives in `core/` (no DOM, no network) and is tested in `test/core/`; I/O lives in `adapters/`. See [docs/eng-handoff.md](docs/eng-handoff.md) for the layering being adopted from Engineering's schema-editor.
- To try a branch: push it, then open `https://da.live/app/aemxsc/sc-studio/studio?ref=<branch>`. Merging to `main` updates every site.
- Main files: `studio.js` (routing, record mode), `ui/page/page.js` (visual editor; it composes `address.js`, `records.js`, `bridge.js` and `chrome.js` beside it), `bridge.js` (runs in apps; keep it a dependency-free classic script), `ui/form/live.js` and `ui/form/` (SC Editor's form: Experience Workspace's own, with Studio's fields), `ui/tool-panel/controller.js` (the tool panel on the right) and `ui/info/controller.js`, `ui/versions/controller.js`, `ui/references/references.js`, `ui/switcher/switcher.js` and `ui/outline/controller.js` (its views).
- Conventional commits (`feat:`, `fix:`, `docs:` …). Branch off `main`; open a PR.
