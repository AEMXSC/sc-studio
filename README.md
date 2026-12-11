# SC Studio

**Edit AEM structured content where people see it, in any app, and govern it like a Content Fragment.**

Structured content in Experience Workspace is a set of JSON records that any channel can read: a Next.js or React app, a kiosk, an EDS page. SC Studio is the Experience Workspace app for authoring those records, with two editors that open the same records:

- **Visual editor:** open any app by its address, click its content and type in place, as in Universal Editor. Every place on the page that shows the record updates as you type.
- **SC Editor:** one record with all its fields, a live preview of every channel that uses it, and its metadata, versions and references, as in the Content Fragment editor.

![The visual editor in Experience Workspace: the WKND app with a trail alert's title selected and editable in place, and its record in the panel on the right](docs/images/01-visual-editor.png)

## Why SC Studio

- **Edit the experience, not a form.** Authors work on the real app, not on a field list. What they change is what visitors see.
- **One record, every channel.** The same record feeds the app, the website and the kiosk. Before publishing, authors preview each channel, as a draft or as it's live.
- **Governed like a Content Fragment.** Status, metadata that's never published, saved versions with field-by-field compare and restore, and references both ways: what uses this record and what it uses.
- **Any front end, two additions.** A meta tag and a script, plus Universal Editor's `data-aue-*` attributes. A coding agent can do it all from [AGENTS.md](AGENTS.md).
- **One app for every site.** Each site turns it on in its Experience Workspace config. There's nothing to deploy per site.

## Features

### Visual editor

| | |
|---|---|
| **Open any app** | Paste its address. Studio reads the site from the app's `sc:site` tag and reports how many records are on the page. It remembers the last app you opened, and `?app=<address>` links open an app directly. |
| **Click to edit** | In Edit mode, hovering outlines what can change, with the field's label. A click opens that record on the right with the field selected. |
| **Type in place** | Text and rich text are edited on the page (Enter finishes, Esc undoes). Images, links, lists and other fields are edited in the panel. Images come from AEM Assets or an upload. |
| **Live drafts** | Every copy of the record on the page updates as you type, and the record saves itself. |
| **Preview and devices** | Preview mode lets links and buttons work. Desktop, tablet and phone sizes, open in a new tab, undo and redo. |
| **Send** | Sends the records you changed to the AEM preview tier (**Preview**) or live (**Preview & Publish**), as Experience Workspace's page editor names them. |
| **Safe by default** | An app can edit only if its address is in the site's `channels` sheet (localhost is always allowed). No token is ever sent to the app. |

### SC Editor

![SC Editor in Experience Workspace: the Lofoten Sea Kayak record's fields on the left, and the WKND app showing it on the right](docs/images/02-sc-editor.png)

| | |
|---|---|
| **Header** | A record switcher for the folder and **Open in visual editor**; below it, as in Experience Workspace's page editor, **Editor \| JSON preview**, the record's status, **···** (**Edit model**) and **Send** (**Preview**, or **Preview & Publish**). |
| **Form** | Every field in the model, with a Fields list to jump around, required and error markers, autosave, rich text, and pickers for referenced records and tags. Values are checked against the model with the SC SDK. |
| **Channel preview** | Every channel that uses the record, from the site's `channels` sheet: Draft (as you type) or Live, at the channel's device size, or full screen. |

**The details panel**, a card beside the preview as in Experience Workspace's page editor. The split-panel button at the end of the preview's toolbar opens it; **Info**, **Versions** and **References** are its tabs, and it closes from its header:

| Panel | What it shows |
|---|---|
| **Info · Basic** | Status (Draft, Previewed, Published), title, location with a copy button, model (opens it in SC Model Editor), first version, last modified, number of versions, last previewed and last published, each with who did it |
| **Info · Metadata** | A form defined by the model's metadata model: for example owner, MLR status, job code, approval and expiry dates, audience and regions. It's stored beside the record and never previewed, published or delivered. See [Metadata](#metadata-any-project). |
| **Versions** | Save a labelled version, see who changed what and when, compare any saved version with the current one field by field, and restore it. Publishing saves a version too. Edits made without a saved copy are listed as history only. |
| **References** | **Used by:** the records that point at this one, so you know what a change reaches. **Uses:** the records it points at. |

| | | |
|---|---|---|
| ![Info, Basic tab: status, title, location, model, versions, previewed and published](docs/images/03-sc-editor-info.png) | ![Info, Metadata tab: content owner, MLR status, job code, approval and expiry dates, audience, regions](docs/images/04-sc-editor-metadata.png) | ![Versions: Save version, a saved Published version compared with now, and edits listed as history](docs/images/05-sc-editor-versions.png) |
| **Info · Basic** | **Info · Metadata** | **Versions** |
| ![References: Used by (2) and Uses (1)](docs/images/06-sc-editor-references.png) | ![JSON preview: the record as apps receive it](docs/images/07-sc-editor-json.png) | ![The record switcher listing the folder's other alerts](docs/images/08-sc-editor-switcher.png) |
| **References** | **JSON preview** | **Switcher** |

### SC Model Editor

![SC Model Editor: the healthcare drug model's fields as cards, and the Properties of its Fragment Reference to safety information](docs/images/09-model-editor.png)

Models (JSON Schema) are edited the way Content Fragment models are, at `https://da.live/app/aemxsc/sc-studio/tools/apps/model-editor/model-editor#/<org>/<site>`:

- **Data types** with Content Fragment names: single line, multi line and rich text, enumeration, number, integer, boolean, date and time, **Image** (the SC SDK's shared image type), **Fragment Reference** with allowed models, **Tags** from a taxonomy, Composite, and Multiple field (one model or several).
- **Field settings:** required, read-only, translatable, unique, length limits and patterns.
- **A metadata model** on the model itself, which gives its records the Metadata tab.
- **Build, Components and Schema** views, an Issues list, and checks with the SC SDK before every save. Saving previews and publishes the model.

See [its README](tools/apps/model-editor/README.md).

## Open it

| | URL |
|---|---|
| Visual editor | `https://da.live/app/aemxsc/sc-studio/studio`, then paste the app's address (or `?app=<url-encoded address>`) |
| SC Editor | `https://da.live/app/aemxsc/sc-studio/studio#/<org>/<site>/<path-to-record>`, or open the record from Experience Workspace's browse |
| SC Model Editor | `https://da.live/app/aemxsc/sc-studio/tools/apps/model-editor/model-editor#/<org>/<site>` |

**New to SC Studio?** Start with the **[team guide](docs/guide.md)**: links to try it, access, a tour of both editors, demo talk tracks, setup and troubleshooting.

One copy of this app serves every site. Originally built as Kiosk Studio for the Fréscopa demo. The live form, live drafts and fragment picker are adapted from Kunwar Saluja's [Frescopa Studio](https://github.com/scdemos/demo/tree/main/tools/frescopa-studio) (Apache-2.0), and the two Studios use the same config sheet and messages. SC Model Editor is based on Adrian Kozma's Schema Editor.

---

## Set it up with your code editor

Point your coding agent (Claude Code, GitHub Copilot, Cursor, Codex) at this repo. It reads [AGENTS.md](AGENTS.md), instruments your app and writes the site's config in Experience Workspace. Open your app's folder in the editor and paste:

> Use https://github.com/AEMXSC/sc-studio (read its AGENTS.md) to make this app editable in SC Studio. The Experience Workspace site is `<org>/<site>`. Show me the config changes before you apply them.

What it does:

1. **Reads your app** to find which components render which records and fields, and tells you what it will change.
2. **Adds the bridge:** the `sc:site` meta tag and `bridge.js`, in the right place for Next.js, React/Vite, Astro or EDS.
3. **Marks up your components** with `data-content-path` and `data-aue-*`, so clicks select records and text edits in place.
4. **Writes the config** with [`scripts/setup-site.mjs`](scripts/setup-site.mjs): `editor.path` rows, `channels` rows and `sc-studio.form` = `live`. It shows you a dry run first, only adds rows, and backs both configs up before saving.
5. **Checks it** with your app on localhost in the visual editor.

**Records on an Edge Delivery site?** If a record's preview page shows `x-schema-name`, `title` and the other fields as a list of headings, open the site's code repo and paste:

> Use https://github.com/AEMXSC/sc-studio (read its AGENTS.md, "Make a site's records visual") to make the records on `<org>/<site>` look like real content. Show me each record page and the config changes before you apply them.

It copies [`templates/blocks/da-form/`](templates/blocks/da-form/) into the site, writes one block per model that draws its record the way its channel shows it (a card, an email, an app screen), and makes each record's page its preview in SC Studio. [frescopa26](https://main--frescopa26--aemxsc.aem.page/roasts/morning-ritual) is the example.

The org config write needs an org admin. You can also run the script yourself:

```bash
npx github:adobe-rnd/da-auth-helper token     # once: an Experience Workspace token in ~/.aem/da-token.json
node scripts/setup-site.mjs --site <org>/<site> --folders offers,heroes \
  --channel "offer|App · offers|https://my-app.vercel.app/?tier={tier}|desktop"          # dry run
# the same with --apply to write
```

## Use it on a site (three steps)

These are the steps the script and the agent do for you.

### 1. Point a records folder at the app (org config)

In `https://da.live/config#/<org>/`, add an `editor.path` row for each folder of records:

| key | value |
|---|---|
| `editor.path` | `/<org>/<site>/<folder>=/app/aemxsc/sc-studio/studio#` |

Keep the trailing `#`. The path is case-sensitive. The value is relative, so records open in Studio on whichever host Experience Workspace runs on (`da.live` or `author.aem.live`); older rows with `https://da.live/…` still work but always open on `da.live`. Opening a record in that folder now opens SC Studio instead of the plain form.

### 2. Tell it what to preview (site config)

In the **site** config (`https://da.live/config#/<org>/<site>/`), add a sheet named `channels` with one row per channel. A sheet named `previews` works too (the earlier name). `channels` is what Frescopa Studio reads, so one sheet serves both Studios:

| schema | label | url | device |
|---|---|---|---|
| `wknd-trail-alert` | App · trail alert | `https://my-app.vercel.app/?tier={tier}&cf={path}` | `desktop` |
| `wknd-trail-alert` | Website · trip companion | `https://main--{site}--{org}.aem.{tld}/trip-companion` | `desktop` |
| `roast` | Kiosk · roast | `https://my-kiosk.vercel.app/?tier={tier}&product={path}` | `kiosk` |

- **schema:** the record's schema name. Rows for the open record's schema are shown. Leave it empty to show the row for every schema.
- **url:** must be `https://`. `http://localhost` rows are also shown while Studio runs locally (`?ref=local`), so you can preview an app you're still building. Tokens:

  | token | value |
  |---|---|
  | `{tier}` | `preview` or `live` (the **Draft** / **Live** toggle in the app) |
  | `{tld}` | `page` or `live`, for `aem.page` / `aem.live` |
  | `{path}` | record path, e.g. `/wknd-next/alerts/leave-no-trace` |
  | `{slug}` | last path segment, e.g. `leave-no-trace` |
  | `{org}`, `{site}` | from the record |

- **device:** `phone` (390×844, the default when empty), `tablet` (820×1180), `desktop` (1280×800), `kiosk` (1080×1920) or `car` (1280×480). The frame scales to fit.

A site with neither sheet still opens the form, with a note saying no channels are configured.

### 3. Turn on SC Editor (site config)

In the site config's **data** sheet, add `sc-studio.form` = `live`. Records then open in SC Editor. Without it they open in the older embedded form (see [Choose the form](#choose-the-form)).

## Visual editor: open any app and edit it in place

Open `https://da.live/app/aemxsc/sc-studio/studio` and paste your app's address (a Next.js, React or Astro app, or any web page) into the location in the middle of the header. Studio is laid out like Universal Editor: the app is the canvas, the record you click opens in the properties rail on the right, and the header has the same controls.
- **✎ Edit** (the default): hovering outlines what you can change. Clicking selects it, shows its name in a label above it, and opens its record in the rail with the field outlined.
- **Text and long text** can be typed straight into the app. Esc undoes the edit, Enter finishes a one-line field.
- **Images and other fields** are edited in the rail. An image field is a card with its thumbnail.
  - **+ Add** offers **Upload from computer**, into the record's media folder in Experience Workspace (`<folder>/.<record>/`, as in canvas), and **AEM Assets**: Adobe's Assets Selector with Content Advisor, on the site's `aem.repositoryId`.
  - Clicking the card reopens AEM Assets in that image's folder.
  - Being checked: an uploaded file's `content.da.live` address needs an Experience Workspace sign-in, so confirm the published record's image is public before relying on uploads.
- **As you type,** every place on the page that shows the same record updates, and the record autosaves to Experience Workspace.
- **▶ Preview** turns editing off, so links and buttons work.
- **Other header controls:** the device button sizes the app (desktop, tablet, phone), and ↗ opens it in a new tab.
- **Send** publishes, with Experience Workspace's names:
  - Choose the destination, **Preview** (the AEM preview tier) or **Preview & Publish** (live).
  - **View** lists the records on the page with their status (Modified, Published, Not published). Changed ones are selected.
  - Send previews each selected record (and, for Preview & Publish, publishes it). A toast reports the result.
- **Studio reopens the last app** you opened.
- **The address follows the app** as you navigate inside it.
- **Edit schema** is in the rail's "…" menu, and **Open in SC Editor** at the top of the rail opens the record in SC Editor (its **Open in visual editor** brings you back).

Studio opens the app with `tier=preview` added to its address, so the app shows previewed records along with the drafts. `?app=<url-encoded address>` on Studio's URL opens an app straight away.

### Make your app editable (three additions)

```html
<!-- 1. which Experience Workspace site the records come from -->
<meta name="sc:site" content="<org>/<site>">
<!-- 2. the bridge (a classic script; inert unless SC Studio frames the page) -->
<script src="https://main--sc-studio--aemxsc.aem.live/bridge.js" defer></script>
<!-- 3. Universal Editor's markup: the record on an element, a field on its children -->
<article data-content-path="/wknd-next/alerts/leave-no-trace">
  <h3 data-aue-prop="title" data-aue-type="text" data-aue-label="Title">…</h3>
  <div data-aue-prop="details" data-aue-type="richtext" data-aue-label="Details">…</div>
  <img data-aue-prop="image" data-aue-type="media" data-aue-label="Image" src="…">
</article>
```

- **Where to put them.** Next.js: in `app/layout.tsx`. Astro: in your layout's `<head>`. React/Vite: in `index.html`.
- **Field names.** `data-aue-prop` is the record's field name. If your markup uses other names (an app built for Content Fragments), map them with `<script type="application/json" id="sc-bridge-config">{"props":{"heroImage":"image"}}</script>`.
- **Types.** `text` is one line. `richtext` is long text: a blank line starts a paragraph. `media` is an image URL.
- **Computed content.** To re-render something computed from a field, listen for `window.addEventListener('sc:draft', (e) => …)`. `e.detail` is `{ path, data }`.

**Who can edit.** The app's origin must match a `url` in the site's `channels` sheet. Apps on `localhost` can always edit. Other apps open read-only, with a message.

**Messages** (all carry `v: 1`; Studio only accepts them from the framed app's origin, and the bridge only from SC Studio's):

| From | Type | Payload |
|---|---|---|
| app | `sc:ready` | none (sent to `*`) |
| Studio | `sc:connect`, `sc:mode` | `{ edit }` |
| app | `sc:page` | `{ site, url, records }` |
| app | `sc:select` | `{ path, field, label, kind, inline }` |
| Studio | `sc:record` | `{ path, data }`: the stored record, so inline editing starts from its real value (e.g. with `{{tokens}}`) |
| app | `sc:edit` | `{ path, field, value }` |
| Studio | `sc:draft` | `{ path, data }` |

**Where an edit goes:**

| Step | What happens | Who sees it |
|---|---|---|
| You type | The draft shows in the app, and the record is saved to Experience Workspace | Only you, in Studio |
| **Preview** | The record goes to the preview tier | Apps reading `tier=preview` |
| **Preview & Publish** | The record goes live | Everyone, on their next load |

The app's own code only changes when you deploy it. Studio edits content, never code. A local app edits the same records as production, so for rehearsals point it at a separate site.

## Choose the form

**SC Editor** is the `live` form: drawn by SC Studio on the structured content SDK, the same engine as Experience Workspace's own form, so both open the same record. It autosaves, has **Send** (**Preview**, or **Preview & Publish**) and **Edit model** next to it, and is the form that sends live drafts. If someone changes the record elsewhere while Studio is in the background, Studio reloads it instead of overwriting their change. Every AEMXSC site uses it (`sc-studio.form` = `live`).

Without that setting, SC Studio embeds the stock form, with its **Send** and **Edit schema**.

The stock form is still available. It moved from `aemsites/sc-editor` into da-live ([adobe/da-live#1477](https://github.com/adobe/da-live/pull/1477)), and its **asset picker** (image and file fields from AEM Assets, including Dynamic Media) ships there with [adobe/da-live#1520](https://github.com/adobe/da-live/pull/1520). Embedded forms don't send live drafts: the channel updates after the form's **Send**.

| key | form | live drafts | asset picker |
|---|---|---|---|
| `headless` (default) | stock sc-editor form, hosted inside Studio without a second Experience Workspace header | no | no |
| `live` | drawn by SC Studio | yes | no |
| `shell` | the same form as a full da.live page | no | no |
| `dalive` | the da-live form at `da.live/form` | no | when #1520 ships |
| `assets` | da-live's `scassets` preview branch | no | yes, to try it now |

Pick one for a site with a row in the site config's **data** sheet, `sc-studio.form` = `assets`, or for one visit with `?form=assets` on the app URL. Unknown values fall back to the default. Full-page forms sign in by themselves.

**Fragment picker (live form):** a string field with `"format": "fragment"` gets a **Choose** button that opens the [AEM Apps fragment picker](https://github.com/adobe-rnd/aem-apps/tree/main/tools/plugins/fragments). The picker is served from `adobe-rnd/aem-apps` and receives the author's token, the way an Experience Workspace library plugin does.

For the picker, a field references the SDK's image or file type instead of being a URL string. The stored value becomes an object, `{ src, altText }` for images and `{ src }` for files, so channel apps must read `image.src` as well as a plain string:

```json
"image": {
  "$ref": "https://raw.githubusercontent.com/adobe/da-sc-sdk/main/schemas/image/v1.0.0.json",
  "title": "Image",
  "required": ["altText"]
}
```

AEM Assets appears in the picker when the site config has `aem.repositoryId`. Images are copied into the media bus on preview or publish, like Canvas does, so a later change in AEM shows on the next preview or publish. Files are saved as links and stay in sync.

## Live drafts

With the live form, on the **Draft** view, Studio sends the draft to the channel 250 ms after each change. Nothing is saved or published for this. The messages are the same as Frescopa Studio's, so an app built for either Studio works in both:

1. The app tells Studio it's ready: `window.parent.postMessage({ type: 'structured-content-ready' }, '*')` (no data in it).
2. Studio sends `{ type: 'structured-content', org, site, path, data }`, only to the channel's own origin. The app checks that the message comes from Studio's origin (`https://<branch>--sc-studio--aemxsc.preview.da.live`) and that `org`, `site` and `path` are a record it shows. Then it renders `data`, the record's fields.

An app that doesn't listen still works in Studio. It shows the change after **Preview**. For an example, see `src/components/StudioDrafts.tsx` and `src/lib/studio-drafts.ts` in [wknd-next](https://github.com/AEMXSC/wknd-next). It patches the elements rendered from the record and leaves the rest of the page alone.

## Metadata (any project)

Record mode's details panel has a **Metadata** tab under **Info**, as the Content Fragment editor has. It shows:

1. **The record's shared metadata**, Schema name and Title. Every model in the Structured Content standard (a document schema, as Engineering's Schema Editor and SC Model Editor save it) has these. They are locked.
2. **The model's own metadata fields**, defined in SC Model Editor: build them as a component, then pick it as the model's **Metadata fields** (`"x-metadata": "<component>"` on the root). Each field is either:
   - **delivered**: saved in the record's own `metadata`, next to `schemaName` and `title`, and published with the record. The standard's metadata allows other properties, and SC SDK 0.9 validates the record;
   - **internal** (`"x-internal": true`): saved beside the record at `/.metadata/<record path>`, never previewed, published or delivered. The standard has no "not delivered" yet.
3. **The governance form**, if the model names a governance model (below).

The standard locks its metadata to Schema name and Title, and an SDK change is the only way to add fields there. So `x-metadata` and `x-internal` are SC Studio's extension: the SDK and Engineering's Schema Editor keep them as they are, and the model stays a valid document schema. See `core/model/metadata-schema.js`.

### Governance model

The older way: a form for metadata kept beside each record, under `/.governance/<record path>`. It's never previewed, published or delivered: not in the record's JSON, pages or index.

A model gets that form by naming a metadata model: `"x-governance": "<model>"`. The healthcare site uses `hls-governance`, with MLR status, job code and reviewers. To give every model on a site one in a single step:

```bash
npx github:adobe-rnd/da-auth-helper token      # once: an Experience Workspace token in ~/.aem/da-token.json
node scripts/add-metadata.mjs --site <org>/<site>                     # dry run: what it would do
node scripts/add-metadata.mjs --site <org>/<site> --name <site>-metadata --apply
```

- **It creates the metadata model** from `templates/metadata.schema.json` (owner, review status, approval, review and expiry dates, markets, reviewers, notes), unless the site already has one by that name. Use `--template <file>` for your own fields, as healthcare has.
- **It adds `x-governance`** to every model that doesn't name one yet. Use `--models a,b` to limit it.
- **It backs up** every model to `./metadata-backup-<site>-<time>/` first.
- **It previews and publishes** each model it saves, as SC Model Editor does.

Fields can be changed later in SC Model Editor like any model. WKND uses `wknd-metadata`, made this way.

## How it works

- **Visual editor:** `page.js` frames the app, and `bridge.js` (loaded by the app) reports its records and the author's clicks and edits.
- **SC Editor:** `live.js` loads the record and its schema from Experience Workspace (`admin.da.live`), runs the SDK engine, autosaves, and previews and publishes with the AEM admin API. The form is Experience Workspace's own (`ui/form/`), with Studio's fields for references, images, tags and fragments (`picker.js`). `switcher.js`, `outline.js`, `info.js`, `versions.js` and `references.js` are the header menu, Fields list and side panels.
- **Embedded forms:** Studio hosts the stock form in an iframe and passes the author's token and the record path to it.
- **Watching:** every 4 seconds Studio reads the record from `da-sc` for the selected tier. When the record changes (a Preview, a Send or a publish), it reindexes that path in the Structured Content API and reloads the channel.
- **Cache-busting:** the channel URL gets a `studio=<timestamp>` value on each reload.

Your channel pages must allow being framed by `da.live`. Next.js and EDS pages do by default.

## Sites using it

| Site | Folders | Channels | Visual editor app |
|---|---|---|---|
| `aemxsc/wknd-adventures` | `/wknd-next` | wknd-next-sc app (desktop, phone), `/trip-companion` | `wknd-next-sc.vercel.app` |
| `aemxsc/hls-structured` | `/drugs`, `/safety-info`, `/medication-guides`, `/providers`, `/landing-pages` | Record page, drug page that uses it | `sc-hls-prototype.vercel.app` |
| `aemxsc/frescopa26` | `/roasts`, `/product-stories` | Fréscopa kiosk, roast pages | none |
| `aemxsc/citizens` | `/sc` | `/sc-demo` offers page | `main--citizens--aemxsc.aem.live/sc-demo` |

## Develop

There's no build step. Everything (`studio.html`, `studio.js`, `bridge.js` and the rest) is served as-is by AEM Code Sync from `main`. Run `npm test` for the unit tests. To try a change before it reaches every site, push a branch. Then open `https://da.live/app/aemxsc/sc-studio/studio?ref=<branch>#/<org>/<site>/<record>`.

The Structured Content API (`sc-api` / `da-sc` workers) is experimental, not a supported product API.
