# SC Studio: team guide

*For the XSC team: how to demo SC Studio, how to get access, and how to set it up on your own site.*

SC Studio is an **Experience Workspace app for AEM structured content**. It has two editors that open the same records:

| | **Visual editor** | **SC Editor** |
|---|---|---|
| **What it is** | Your app on the canvas. Click any content and edit it in place, as in Universal Editor. | One record with all its fields, its channels, metadata, versions and references, as in the Content Fragment editor. |
| **Open it** | [`da.live/app/aemxsc/sc-studio/studio`](https://da.live/app/aemxsc/sc-studio/studio), then paste the app's address | Open a record in a mapped folder from Experience Workspace's browse, or `studio#/<org>/<site>/<record>` |
| **Best for** | Marketers and demos: "edit the experience, not a form" | Content owners and regulated content: review, metadata, history, where it's used |

Both editors save to the same record in Experience Workspace, and every channel that reads that record updates. **Open in SC Editor** and **Open in visual editor** move between them.

**Contents:** [Try it now](#try-it-now) · [Get access](#get-access) · [Visual editor](#visual-editor) · [SC Editor](#sc-editor) · [Demo talk tracks](#demo-talk-tracks) · [Set it up on your site](#set-it-up-on-your-site) · [Troubleshooting](#troubleshooting) · [Links](#links)

---

## Try it now

| Open | Link |
|---|---|
| Visual editor on the WKND app | [studio?app=wknd-next-sc.vercel.app](https://da.live/app/aemxsc/sc-studio/studio?app=https%3A%2F%2Fwknd-next-sc.vercel.app%2F) |
| Visual editor on Citizens offers (an EDS page) | [studio?app=…citizens…/sc-demo](https://da.live/app/aemxsc/sc-studio/studio?app=https%3A%2F%2Fmain--citizens--aemxsc.aem.live%2Fsc-demo) |
| SC Editor on a healthcare safety record (ISI) | [Corvanta ISI](https://da.live/app/aemxsc/sc-studio/studio#/aemxsc/hls-structured/safety-info/corvanta-isi) |
| SC Editor on a WKND trail alert | [Leave No Trace](https://da.live/app/aemxsc/sc-studio/studio#/aemxsc/wknd-adventures/wknd-next/alerts/leave-no-trace) |

Sign in to Experience Workspace with your Adobe ID when asked.

## Get access

You need **write** access to the site in the `aemxsc` Experience Workspace org. Without it, Studio opens but can't load or save records.

Ask an AEMXSC org admin to add your Adobe ID to these rows of the org's permissions sheet (`https://da.live/config#/aemxsc/`):

| Path | Actions | Gives you |
|---|---|---|
| `/<site>/ + **` | `write` | The site's records and models |
| `/<site>/CONFIG` | `read` | The site's channels and settings, which Studio reads |

The WKND and healthcare sites (`wknd-adventures`, `hls-structured`) are already open to the `aemxsc` IMS org, so most of the team has access already.

---

## Visual editor

![The visual editor in Experience Workspace: the WKND app on the canvas, the Torres del Paine alert title selected and editable in place, and its record in the panel on the right](images/01-visual-editor.png)

*The WKND app in the visual editor. The trail alert's title is selected on the page. Its record is open on the right, with that field outlined.*

1. **Open an app.** Go to `https://da.live/app/aemxsc/sc-studio/studio` and paste the app's address into the address bar at the top. Studio reads which site the app uses from the page itself and reports **"aemxsc/wknd-adventures · 15 records on this page"**.
2. **Click to edit.** In **✎ Edit** mode, hovering outlines what you can change. Clicking selects it and opens its record on the right.
   - **Text** can be typed straight into the page. Enter finishes a one-line field, and Esc undoes.
   - **Images, links, lists and other fields** are edited in the panel. Images come from AEM Assets or an upload.
3. **Watch it update.** As you type, every place on the page that shows that record changes too, and the record saves itself. The alert above shows in three places on the WKND home page.
4. **Preview and publish.** **▶ Preview** turns editing off, so links and buttons work. **Send** sends the records you changed to **Preview** (the AEM preview tier) or **Preview & Publish** (live).
5. **Go deeper.** **Open in SC Editor** at the top of the panel opens the same record with every field, its metadata and its history. **Open in visual editor** there brings you back.

Other controls: the device button (desktop, tablet, phone), **↗** opens the app in a new tab, **Undo** and **Redo** (Ctrl+Z, Ctrl+Shift+Z). Studio remembers the last app you opened.

**Which apps work:** any web app (Next.js, React, Astro, an EDS page) that adds the bridge script and Universal Editor-style markup. See [Make your app editable](../README.md#make-your-app-editable-three-additions).

---

## SC Editor

![SC Editor in Experience Workspace: the Lofoten Sea Kayak record, its fields on the left and the WKND app that shows it on the right](images/02-sc-editor.png)

*A WKND adventure in SC Editor. Its fields are on the left. On the right is the WKND app that shows it, updating as you type.*

Opening a record from a mapped folder in Experience Workspace's browse (`https://da.live/#/<org>/<site>/<folder>`) opens SC Editor.

**Header**

- **‹ folder › title ▾**: the folder goes back to browse. The **▾** menu lists the folder's other records, to switch without going back.
- **Open in visual editor**: the same record, on the app page that shows it.
- **Editor | JSON preview**: the form, or the record as the JSON that apps receive.
- **···** → **Edit model**: opens this record's model in SC Model Editor, in a new tab.
- **Send** → **Preview**, or **Preview & Publish**: send the record to the AEM preview tier, or live. The status in the toolbar says where it is: *Saved, not previewed yet*, *Previewed, not published*, or *Published*.

**Left: Fields.** Every field in the model. Click one to jump to it. Required fields are marked with *, and a field with an error is flagged.

**Middle: the form.** Changes save to Experience Workspace as you type. Rich text fields have a small toolbar. Reference fields (a drug, an alert) have **Open**, to open the referenced record.

**Right: the channel preview.** Every channel that uses this record, from the site's `channels` sheet. Pick one from the menu. **Draft** shows your changes as you type, and **Live** shows what visitors see. **Open channel ↗** opens it full screen.

**Right: the details panel.** The split-panel button at the end of the preview's toolbar opens it beside the preview, as Experience Workspace's page editor opens its right panel. **Info**, **Versions** and **References** are its tabs; the split-panel button in its header closes it.

| | |
|---|---|
| ![The Info panel's Basic tab: status, title, location, model, first and last versions, previewed and published dates](images/03-sc-editor-info.png) | ![The Info panel's Metadata tab: content owner, MLR status, job code, approved and expiry dates, audience, regions](images/04-sc-editor-metadata.png) |
| **Info · Basic.** Where the record is: its status, location, model, versions, and when it was last previewed and published, and by whom. | **Info · Metadata.** Metadata kept beside the record and never delivered to apps. For healthcare, it's the MLR review: owner, status, job code, approval and expiry dates. Each site picks its own fields. |
| ![Versions: a label box with Save version, and the record's history with Compare and Restore](images/05-sc-editor-versions.png) | ![References: Used by (2), the drug and the landing page; Uses (1), the drug](images/06-sc-editor-references.png) |
| **Versions.** Save a labelled version ("Before MLR"), compare any saved version with the current one field by field, and restore it. Publishing saves a version too. Edits made without a saved copy are listed as history only. | **References.** **Used by** lists the records that point at this one, so you know what a change reaches. **Uses** lists the records it points at. |
| ![JSON preview: the record as JSON](images/07-sc-editor-json.png) | ![The record switcher open on a WKND alert, listing the folder's other alerts](images/08-sc-editor-switcher.png) |
| **JSON preview.** Exactly what apps get from the Structured Content API. Read-only. | **Switcher.** The **▾** next to the title lists the other records in the folder. |

**On a laptop:** under 1600 px wide, the Fields list shows icons only. Under 1440 px, the Info, Versions and References panel covers the preview while it's open.

---

## Demo talk tracks

### WKND: edit the experience, not a form (3 minutes)

1. **Frame it.** *"WKND keeps its trail alerts, adventures and heroes as structured content in AEM. One record feeds the member app, the phone view and the website."*
2. **Open the app** in the [visual editor](https://da.live/app/aemxsc/sc-studio/studio?app=https%3A%2F%2Fwknd-next-sc.vercel.app%2F). *"This is the real Next.js app, not a mock-up."*
3. **Edit in place.** Click the Torres del Paine alert's title and type. *"It changes in the alerts band, on the Patagonia card and in My Trip: one record, three places."*
4. **Show the record.** **Open in SC Editor**. *"Same content as a governed record: every field, the channels that use it, its versions."* Switch the channel to **Website · trip companion** to show the EDS site using the same alert.
5. **Publish.** **Send** → **Preview & Publish**. *"Every channel picks it up on its next load. No rebuild, no deploy."*
6. **Optional contrast.** The Content Fragment version of the same app at [wknd-next.vercel.app](https://wknd-next.vercel.app), in Universal Editor. Same app, different back end.

### Healthcare: regulated content in one place (3 minutes)

1. **Frame it.** *"A pharma brand reuses its Important Safety Information on every drug page, ad and app. Changing it needs MLR approval."*
2. **Open the [Corvanta ISI](https://da.live/app/aemxsc/sc-studio/studio#/aemxsc/hls-structured/safety-info/corvanta-isi).** The drug page that uses it is on the right.
3. **Metadata.** The details panel's **Info** tab → **Metadata**: MLR status, job code, approval and expiry dates. *"Review data lives with the content but is never published."*
4. **Where it's used.** The **References** tab: the drug and the landing page. *"Before changing it, you know exactly what it reaches."*
5. **Versions.** The **Versions** tab: save "Before MLR", edit a sentence, then **Compare**. *"Reviewers see exactly what changed, field by field. Restore is one click."*
6. **Send** → **Preview & Publish** once approved. Every page and channel that uses the ISI gets the new version.

### Fréscopa kiosk: change a device's screens without a release (3 minutes)

The kiosk's attract loop and menu are sent to it as [A2UI](https://a2ui.org): which components, in which order, with which words. It's how an in-flight screen, an in-car display or a native app can change without a release.

1. **Frame it.** *"Airlines, carmakers and retailers wait months to change a screen on a device. Here the layout itself is content in AEM, and the kiosk draws it with its own components."*
2. **Open the [menu screen record](https://da.live/app/aemxsc/sc-studio/studio#/aemxsc/frescopa26/kiosk/menu).** The kiosk is on the right (**Kiosk · A2UI screen**). Press **J** in the kiosk to show the A2UI messages.
3. **Change the layout.** Move the **Machines** section up with its arrow. *"The kiosk rearranged itself: one `updateComponents` message. No app release."*
4. **Change the words.** Edit the banner's heading. *"Only an `updateDataModel` this time: layout and words travel separately."* Then open a roast from the menu: its story comes from its own record, its price from Adobe Commerce.
5. **Ask the barista.** In the [kiosk](https://frescopa-kiosk.vercel.app/?ui=a2ui&start=menu), tap **Ask the barista**, then **Bright and fruity**. *"An agent arranged that screen, but every word and picture is from an AEM record. The agent arranges; AEM speaks."*
6. **Publish.** Every kiosk picks it up on its next sync (15 seconds).

Native apps get the same messages from `https://frescopa-kiosk.vercel.app/api/a2ui/menu`. See the kiosk's [A2UI mode](https://github.com/AEMXSC/frescopa-kiosk#a2ui-mode-screens-without-a-release).

---

## Set it up on your site

### Fastest: let your code editor do it

Open your app's folder in Claude Code, GitHub Copilot, Cursor or Codex, and paste:

> Use https://github.com/AEMXSC/sc-studio (read its AGENTS.md) to make this app editable in SC Studio. The Experience Workspace site is `<org>/<site>`. Show me the config changes before you apply them.

The agent follows this repo's [AGENTS.md](../AGENTS.md):

1. It reads your app and tells you what it will change.
2. It adds the bridge and the markup (step 5 below).
3. It writes steps 1–3 of the config with [`scripts/setup-site.mjs`](../scripts/setup-site.mjs). You get a dry run first; it only adds rows and backs up both configs.
4. It has you check the result in the visual editor on localhost.

Org config changes need an AEMXSC org admin. If you aren't one, the agent gives you the lines to send to them.

### By hand

Everything below is configuration in Experience Workspace except step 5, which is a few lines in your app. Full details are in the [README](../README.md).

### 0. Structured content (once per site)

- **Models** are JSON Schema, made in SC Model Editor and stored at `/.da/forms/schemas/<name>.html`.
- **Records** live in one folder per type, for example `/wknd-next/alerts/`.
- **Index:** build the site's query index once per tier (`POST https://sc-api.adobeaem.workers.dev/{preview|live}/<org>/<site>/query.json`). After that, each publish reindexes its record. Apps only ever GET it.

### 1. Open the folder in SC Studio (org config)

In `https://da.live/config#/<org>/`, **data** sheet, add one row per records folder. Keep the trailing `#`; the path is case-sensitive.

| key | value |
|---|---|
| `editor.path` | `/<org>/<site>/<folder>=/app/aemxsc/sc-studio/studio#` |

> **The org config is shared.** Every site in the org reads it, and it holds permissions too. Add your rows and leave the others as they are.

### 2. List the channels (site config)

In `https://da.live/config#/<org>/<site>/`, add a sheet named **`channels`**, one row per place a record shows:

| schema | label | url | device |
|---|---|---|---|
| `wknd-trail-alert` | App · trail alert | `https://wknd-next-sc.vercel.app/?tier={tier}&cf={path}` | `desktop` |
| `wknd-trail-alert` | Website · trip companion | `https://main--{site}--{org}.aem.{tld}/trip-companion` | `desktop` |
| `safety-info` | On a drug page that uses it | `https://sc-hls-prototype.vercel.app/view{path}?tier={tier}&context=page` | `desktop` |

Tokens: `{tier}` (`preview` or `live`), `{tld}` (`page` or `live`), `{path}`, `{slug}`, `{org}`, `{site}`. Devices: `phone`, `tablet`, `desktop`, `kiosk`, `car`. An empty **schema** shows the row for every record. The visual editor only lets an app edit when its address matches a `url` here (apps on `localhost` always can).

### 3. Turn on SC Editor (site config)

In the site config's **data** sheet, add `sc-studio.form` = `live`. Without it, records open in the older embedded form. All AEMXSC sites have it. For one visit, `?form=live` on the Studio URL does the same.

### 4. Add metadata (optional)

To give every model a **Metadata** tab, run SC Studio's script once. It's a dry run unless you add `--apply`, and it backs up every model first:

```bash
node scripts/add-metadata.mjs --site <org>/<site> --name <site>-metadata --apply
```

Use `--template <file>` for your own fields, as healthcare does. See [Metadata](../README.md#metadata-any-project).

### 5. Make your app editable in the visual editor

Add the site meta tag, the bridge script and Universal Editor-style markup. See [Make your app editable](../README.md#make-your-app-editable-three-additions). wknd-next, the healthcare prototype and Citizens' `sc-offer` block are working examples.

### Check it

1. Open a record from browse. It opens in SC Editor, the channel menu lists your rows, and the preview shows the record.
2. Edit a field. The **Draft** preview changes as you type.
3. Paste your app's address into the visual editor. The address bar reports your site and the number of records on the page.

---

## Sites using it

| Site | Folders in SC Editor | Visual editor app |
|---|---|---|
| `aemxsc/wknd-adventures` | `/wknd-next` | [wknd-next-sc.vercel.app](https://wknd-next-sc.vercel.app) |
| `aemxsc/hls-structured` (healthcare) | `/drugs`, `/safety-info`, `/medication-guides`, `/providers`, `/landing-pages` | [sc-hls-prototype.vercel.app](https://sc-hls-prototype.vercel.app) |
| `aemxsc/frescopa26` | `/roasts`, `/product-stories`, `/kiosk` (A2UI screens) | Fréscopa kiosk (channels only) |
| `aemxsc/citizens` | `/sc` | [`/sc-demo`](https://main--citizens--aemxsc.aem.live/sc-demo) on the EDS site |

---

## Troubleshooting

| You see | Likely cause | Fix |
|---|---|---|
| A record opens in the plain form or canvas, not SC Editor | No `editor.path` row for its folder, no trailing `#`, or a different case | Fix the row in the org config (step 1) |
| Opening a record from **canvas's** Browse panel opens canvas | Canvas's own Browse panel ignores `editor.path` (Experience Workspace design) | Open records from the main browse (`da.live/#/…`), or use **Open in SC Editor** |
| The old form with **Send**, not SC Editor | The site has no `sc-studio.form` = `live` | Add it (step 3) |
| Studio opens but records don't load or save | No write access to the site | [Get access](#get-access) |
| The app opens read-only with "isn't listed in channels" | The app's address isn't in the site's `channels` sheet | Add a row with its address (step 2) |
| Clicking in the app selects nothing | The app has no bridge, or no `data-content-path` / `data-aue-prop` markup | Step 5 |
| The preview is blank | The channel refuses to be framed (X-Frame-Options, CSP), or it isn't https | Allow `da.live` to frame it, or use **Open channel ↗** |
| No **Metadata** fields, only a note | The model names no metadata model | Step 4 |
| A new record is missing from lists and **References** | The site's index was never built | Build it once per tier (step 0) |

> **Experimental API.** The Structured Content API (`sc-api` and `da-sc` workers) is experimental, not a supported product API.

---

## Links

- SC Studio: [`da.live/app/aemxsc/sc-studio/studio`](https://da.live/app/aemxsc/sc-studio/studio) · repo [AEMXSC/sc-studio](https://github.com/AEMXSC/sc-studio)
- Apps: [wknd-next](https://github.com/AEMXSC/wknd-next) ([structured content](https://wknd-next-sc.vercel.app), [Content Fragments](https://wknd-next.vercel.app)) · [healthcare prototype](https://sc-hls-prototype.vercel.app)
- Adobe docs: [Structured content custom editor](https://www.aem.live/docs/ew/administering/structured-content-custom-editor) · [Structured Content API](https://www.aem.live/docs/ew/developing/structured-content-api)

**Changing SC Studio itself:** push a branch to this repo and open `https://da.live/app/aemxsc/sc-studio/studio?ref=<branch>`. Merging to `main` updates every site that uses it.

*Screenshots are real captures on live AEMXSC content. The first two are inside Experience Workspace. The rest are SC Studio on its own, with email addresses replaced.*
