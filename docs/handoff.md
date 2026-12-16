# SC Studio v1: handoff to Experience Workspace engineering

SC Studio edits one structured content record for every channel that shows it (a website, an
email, a React or Next.js app, a phone app), inside Experience Workspace (EW). **Record mode**
(SC Editor) is the record's form beside a live preview of each channel. **Page mode** (the visual
editor) opens any app, lets the author click its content and edit it in place or in the form,
like Universal Editor for structured content.

v1 is the version we built to hand over. This page says what it is built on, how it follows
your specs, what we checked, and what is left for you. It is written for the engineers who will
take it to GA: where we deviated or fell short, we say so.

For the plan and phase log, see [eng-handoff.md](eng-handoff.md). The contracts Studio reads,
writes and sends are in [spec.md](spec.md); the mental model and layering rules are in
[README.md](README.md); how to extend it is in [recipes.md](recipes.md).

## The bar we built to

The reference is [schema-editor](https://github.com/adobe-rnd/aem-apps/tree/main/tools/apps/schema-editor)
in `adobe-rnd/aem-apps`, plus that repo's `AGENTS.md`. We copied its architecture, its tooling
and its way of using EW's components, and we ran a gate that checks it (aem-apps `a2f59e1`,
profile `aem-apps`, app at `tools/apps/sc-studio`):

| Check | Result |
|---|---|
| Build of the shared SDK bundle (`build:da-sc-sdk`) | pass |
| ESLint, aem-apps' Airbnb config, plus its core-purity rule | pass (313 findings at the start) |
| stylelint, aem-apps' config | pass (78 at the start) |
| `node --test` (515 tests, mirroring the tree) | pass |
| License headers (`license:check`) | pass |

[review.md](review.md) is the gate's review (standards, simplicity, production bugs, spec
fidelity), with every finding and whether it is fixed or still open. It was filled in by a read
of the code paths that write data, plus a standards review and a spec review by separate
reviewer agents; the bugs they found are fixed and listed there.

## How the code is laid out

Same layers as schema-editor, enforced by lint where lint can:

| Folder | Rule |
|---|---|
| `core/` | Pure: no DOM, no network, no Lit. The lint rule `core purity` fails an import of anything else. Record model, metadata schema, versions, routes, channels, page-session rules, the record store and its bus. All of it unit-tested under `node --test`. |
| `adapters/` | The only I/O: DA admin, AEM admin, the Source Bus, the SC API, media, config, the SDK. Each is a small function taking `daFetch`, tested against a fake fetch. `ui/` has no `fetch`. |
| `ui/<view>/` | One Lit element per view, `<view>.js` and `<view>.css`, prefixed `sc-` (EW's are `ew-`, nx2's `nx-`), with a guarded `customElements.define`. Its CSS is in its shadow root. |
| `test/` | Mirrors the tree: `core`, `adapters`, `ui`, `scripts`, `templates`. |
| root | `studio.html`, `studio.js` (routing and record-mode wiring, 283 lines), `studio.css` (the page shell), `bridge.js` (runs in customers' apps). |

State is schema-editor's store plus bus: one `RecordStore` per open record (draft, history, save,
busy, publish), with I/O injected, so views never save or publish; they call the store and
listen to the bus. No function in the app is over 50 lines.

## What we reused from EW

Studio looks like the rest of EW because it uses EW's own pieces wherever EW has one, loaded from
da.live as nx2 loads them (`ui/shared/nx.js`), not copies:

- **The form.** `sc-form` mounts da-live's `<ew-form-fields>` (`blocks/form/views/editor.js`) on
  the record's SDK engine (`@adobe/da-sc-sdk` 0.9.0, bundled), wired as EW's `<ew-form-editor>`
  wires it. Studio's own fields come in through `<sc-form-fields>`, EW's element extended by its
  renderers: references, tags, `x-unique`, Translatable, the fragment picker. Images are EW's
  `<ew-form-asset>`, with EW-shaped sources signed in with Studio's token.
- **nx2 components.** `nx-dialog`, `nx-segmented-btn`, `nx-search`, `nx-popover`, `nx-menu`, the
  toast (`showToast`), the treegrid keyboard (`treegrid-nav.js`), nx2's AEM Assets helpers
  (`utils/aem-assets/*`) and its S2 stylesheets (`buttons`, `form`, `spinner`).
- **Views rebuilt after EW's own.** Versions after `ew-canvas-versions`, Info after
  `da-file-item`, Send after `ew-actions`, Browse after `ew-file-explorer`, the record Outline
  after `ew-form-outline`, the page Outline after `ew-page-outline`, Page after
  `ew-page-metadata`, the header after `ew-canvas-header`, the tool panel after `da-tool-panel`.
  Each is a Lit element drawn as EW's is (same markup and S2 values), not a port of Studio's old
  UI.
- **Spectrum 2.** Every colour, size and radius reads `--s2-*` tokens (from nx2's `styles.css`),
  with the old values as fallbacks. Icons are S2 icons, loaded from Studio's own origin so an SVG
  `<use>` can read them.

## Lit and CSS

- 19 elements (`sc-form`, `sc-form-fields`, `sc-form-toolbar`, `sc-json-view`, `sc-nested-pane`,
  `sc-record-head`, `sc-record-switch`, `sc-rail-panel`, `sc-empty-state`, `sc-info`,
  `sc-versions`, `sc-references`, `sc-send`, `sc-browse`, `sc-outline`, `sc-page-outline`,
  `sc-page-metadata`, `sc-canvas-header`, `sc-tool-panel`), each with its own shadow CSS adopted
  as a constructable stylesheet (`loadStyle(import.meta.url)`), as nx2's own elements do.
- `studio.css` went from about 1,400 lines to 427 and is now the page shell only: tokens and
  resets, the grid and its record-mode and page-mode placement, the device frame, the slotted
  forms' grid, and a few shared buttons. Each element's rules were moved out only after its
  computed styles matched the markup it replaced, node by node, in the deployed page.
- Where EW's components have no hook for what the rail needs, we added the smallest rule we
  could and said why in a comment (see the asks below).

## What we checked

- **Unit tests:** 515, over `core/`, `adapters/`, and the source-level checks in `test/ui/`.
- **Signed-in browser pass** on the WKND demo (`aemxsc/wknd-adventures`, app
  `https://wknd-next-sc.vercel.app/`) and on a throwaway site (`aemxsc/sc-studio-test`):
  - record mode: the form, the Editor | JSON switch, the Outline's jump, the record switcher,
    Info, Metadata (with internal fields), Versions, References, the annotated fields,
    the fragment picker, typing, autosave and Undo;
  - page mode: selecting content in the app, Properties, Outline, Files, Page, Versions, and
    the Send panel's list and statuses (nothing was sent).
- **Reviews** of the whole branch (a production-bug pass over what writes data, and a standards
  and spec pass by separate reviewer agents). The bugs they found are fixed. Studio's own regressions found by hand during the
  work (page mode's channel check, the picker dialog's close button) are fixed and tested.
- **Demo safety:** nothing was sent, previewed, published, restored or re-saved on a demo record
  during testing.

## Beyond EW, on purpose

- Versions: opening "N changes" shows what those edits changed, and comparisons mark only the
  changed text.
- Page mode's Send lists the page's records (Modified or All), with a state and a checkbox each,
  so the author chooses which to send. EW's Send sends one document.
- Page mode's Outline folds records and selects a field in the app; the Page tab shows which
  fields on the page show each head value and links to the page editor.
- Info's Metadata tab: the model's own metadata fields (`x-metadata`), delivered with the record
  or kept internal, and the model's governance record.

## What is left for you, and what we ask of you

We tried to leave you fine-tuning, not refactoring. These are the real gaps:

1. **`studio.css` still exists.** schema-editor has no document-level CSS; Studio owns its whole
   page (the shell and two modes of grid placement), so we kept a page stylesheet. Making the
   frame one element is possible; we judged it the same rules in a shadow root.
2. **A public way to render a field in `<ew-form-fields>`** (by annotation or pointer). We
   override `_renderPrimitive` and `_renderArray`, which are EW's private names.
3. **Size hooks for EW's form fields.** Their inputs have fixed sizes and no CSS variables or
   parts. In page mode's narrow rail we scale four plain fields with `zoom: 1.15`, and only those
   four, because `nx-popover` positions itself in unzoomed pixels and would open beside its
   button. Two variables (input height, textarea minimum height) would replace the workaround.
4. **`nx-dialog`'s `closable` close icon** is an SVG `<use>` from da.live, which can't load
   across origins into Studio's frame, so the X is invisible there. Studio's pickers use a Close
   button in the actions row instead.
5. **`gimme_cookie`** on `content.da.live` and `preview.da.live` answers CORS with `*`, so an
   app in EW's frame (another origin) can't sign in to show a site's media; a DA upload doesn't
   preview in Studio's frame for that reason.
6. **The SC API is experimental** (`sc-api.adobeaem.workers.dev`, and `da-sc` for the delivery).
   Studio reads its index for references and uniqueness and asks it to reindex a path.
7. **The model editor** (`tools/apps/model-editor`, vendored here) writes `x-reference` and
   `x-taxonomy` for references and tags, not `x-semantic-type`. Older models still read and
   save. Models saved by it can't be read by the old Studio, which matters only until this ships.
8. **Setting Studio up in aem-apps** also changes two files outside the app: the shared SDK
   bundle (`tools/deps/da-sc-sdk`) exports the engine and the HTML codecs, and `.eslintrc.js`
   gets Studio's core and Lit blocks. Both are in the gate's overlay.
9. **References need a platform type (prototype in Studio).** Linking one record to another is
   a must-have in multi-property RFPs (an offer to a property, a page section to an alert).
   - **Built here, against the SDK's conventions:** `x-reference` is an `x-` vendor
     annotation, which the schema spec allows and the SDK passes through; the value is a plain
     string, so records stay valid SDK documents. EW's picker, Open, the References panel, and a
     resolver (`core/model/references.js`, tested) that returns the record plus its linked
     records, as headless CMSs return linked entries. See [spec.md](spec.md#resolving-references-prototype).
   - **For engineering to harden:**
     - **A reference type in the SDK.** The SDK has shared schemas for `image`, `file` and
       `metadata` only (0.9.0). A shared `reference` schema (for example `{ "path" }`, plus
       the allowed models) would let the schema editor, EW's form and validation know about it.
       Existing `x-reference` strings would need converting, or the SDK would accept both.
     - **Resolution in delivery.** On Helix 6 a record's `.json` is served directly, so there
       is no step to resolve links in. Delivery (da-sc, or the Helix 6 JSON route) would add
       `references`, for example behind a query parameter, with its own caching and
       invalidation when a linked record is published.
     - **Integrity.** Renaming or deleting a linked record doesn't update or warn about the
       records that link to it; the resolver only lists those links as `unresolved`.
     - Studio's resolver reads linked records through the da-sc worker, or, on a Helix 6 site,
       from the site's own `<path>.json` (no worker converts those).
10. **Localizing structured content (prototype in Studio, on Multi-site Management).** 20+ locales
    with fallback is a must-have in multi-property RFPs.
    - **Built here, on Multi-site Management's own setup:** Studio reads its `locations` sheet
      (`core/model/locations.js`), shows each record's copy per location in Info (own copy,
      inherited, not created) with a link to the MSM app, and resolves references in the record's
      own location first, then up its sources. `core/model/translation-rules.js` and
      `scripts/translation-rules.mjs` write do-not-translate rules per model to
      `.da/translate.json` (`custom-doc-rules`); checked with the localization core's DNT
      engine, only text fields reach translation.
    - **Found on a test site (`aemxsc/sc-studio-test`), MSM prototype `msm-loc-prototype`:** its
      Translate sent the whole record to Google without do-not-translate marks. The saved copy had
      its model name and field names translated (`offer` → `offre`, `title` → `titre`) and
      no fields left. Records can't be translated safely until translation applies the rules.
    - **The fix, proven on the same record:** Experience Workspace's own do-not-translate module
      (`da.live/nx/blocks/loc/dnt/dnt.js`, `addDnt` / `removeDnt`) with the site's
      `.da/translate.json` rules, sent to its Google endpoint (`translate.da.live`), returned a valid
      French record: headline, body, alt text and button label translated; model name, field names,
      choices, references, dates and URLs untouched. MSM needs only to apply the same step.
    - **Early access in Studio, field by field:** the record's **Locales** panel (beside
      Versions: the record across locations, as Versions is the record over time) has a row per
      location, its state named as headless CMSs name it (Translated, Rolled out, Uses <source>,
      Not translated, Needs <source> first), its publish state, and **Translate** for a location
      that translates and has no copy yet (`adapters/translate.js`), as Contentful and Sanity
      translate: from the model, only the record's title and text values
      (`translatableTexts` in `core/model/translation-rules.js`) go to EW's Google endpoint, in
      one request where they fit, and come back into a copy of the source record, saved through
      the SDK as Studio saves any record. Field names, choices, references, dates, URLs and image
      sources can't change because they are never sent, so no do-not-translate marks are needed.
      When the source is saved after a copy, the copy shows **Out of date** (also for a
      location that only rolls out, and as a badge with their count on the Locales tab, EW's menu badge, worked out when the record
      opens, when the tab is shown and after a translation, not on each save) and, where the location translates, **Retranslate**, which
      asks first, saves a version of the copy, then replaces it. Tag, reference and asset fields
      are never sent. A
      translation that breaks a model rule (too long) is saved and named for the author to fix.
      It reuses MSM's `locations` setup, not MSM's code. Helix 6 records (`.json`) are translated
      the same way. Not yet: keeping edits made in a copy when it is retranslated.
    - **For engineering:**
      - **Translation must apply `.da/translate.json` rules** (the localization core in
        aem-apps#96 adds DNT marks from a config; MSM should pass the site's rules), or translate
        records field by field from the model.
      - **Helix 6:** MSM doesn't roll out or translate there yet, and the localization core treats
        JSON as sheets, not `{ metadata, data }` records.
      - **Fallback is per record, not per field;** sources in another site (`site:/path`) aren't
        followed by Studio; a linked location needs the MSM content provider in delivery.
11. **Helix 6: Experience Workspace opens a `.json` record only in its own form.** Studio
    reads, creates (Choose a model, then Create, as EW's form does), saves, previews, publishes,
    versions and translates Helix 6 records as `.json`, and reads the site's config from
    `…/config/editor/da.json`. What it can't do from its side is be the editor EW opens a record
    in:
    - `getEditPath` (da-live `blocks/shared/da-file-item/edit-path.js`) opens a `.json` in the
      folder's `editor.path` editor only when `toEditorName(editor) === EDITOR.FORM` (da-nx
      `nx2/utils/editor-path.js`), which knows only `edit`, `canvas`, `form` and `sheet`. A
      folder routed to an app (`/app/aemxsc/sc-studio/studio#`) opens its records in the sheet
      editor.
    - `da-new` offers New › Structured content under the same test, and `ew-actions`
      (`resolveDocState`, da-nx #1100) resolves a path to its `.json` for Preview and Publish
      only for `EDITOR.FORM`.

    Seen on a Helix 6 site (`aemxsc/sc-studio-h6`, 2026-12-16): with `/offers` routed to
    `/form#`, Browse links its records to `da.live/form#/…` and New offers Folder, Page, Sheet,
    Structured content, Media, Link; routed to `/app/aemxsc/sc-studio/studio#`, the same records
    link to `da.live/sheet#/…` and New offers Folder, Page, Sheet, Media, Link.

    So on Helix 6, `scripts/setup-site.mjs` routes records folders to EW's form, and records open
    in Studio by its links, or by Studio's own New record (the record switcher). One predicate in
    `editor-path.js`, used in those three places, would let an `editor.path` app edit them:

    ```js
    /** Whether an editor.path editor edits structured content (`.json`): EW's form, or an app. */
    export function editsStructuredContent(editor) {
      const name = toEditorName(editor);
      return name === EDITOR.FORM || (Boolean(editor) && name === undefined);
    }
    // edit-path.js:  const jsonInForm = ext === 'json' && editsStructuredContent(editor);
    // da-new.js:     if (!org || !site || !editsStructuredContent(this.editor)) { … }
    // ew-actions.js: resolveDocState tests getEditorName(…) === EDITOR.FORM; getEditorName
    //                returns only a name, so this test needs the rule's editor URL instead
    ```

    A Helix 6 record's `.json` on `aem.page`/`aem.live` is served with no CORS headers, so a
    browser app (another origin) can't read it unless the site adds them in its headers config;
    da-sc's delivery did. Studio's channel watch reads AEM's status instead
    (`adapters/channel-feed.js`); its reference lookup (JSON preview) needs the site's CORS.
12. **Known rough edges:**
   - A channel URL that puts `{path}` straight after the host
     (`https://main--{site}--{org}.aem.{tld}{path}`) can't make its own origin an editable app
     (`core/model/page-session.js`, behaviour inherited from `main`). App channels are unaffected.
   - Two desktop-first media queries; aem-apps asks for mobile-first. Studio is a desktop tool,
     as schema-editor is.
   - `adapters/shell.js` and `adapters/assets.js` have no unit test (a browser, and a module
     loaded from da.live).
   - **Helix 6** (see 11): page mode's Browse lists only `.html`; Info › Metadata's internal and
     governance documents and `scripts/add-metadata.mjs` still write `.html`.

**Not exercised in the final browser pass:** the nested record rail (a reference's Open) and the
AEM Assets selector inside the picker dialog (both were tested earlier, before the last
refactor, and are covered by unit tests of their logic), selecting a record's standard
`{ src, alt }` image from the app, and anything that sends, previews or publishes.

## Try it

- Record mode: `https://da.live/app/aemxsc/sc-studio/studio#/aemxsc/wknd-adventures/wknd-next/adventures/patagonia-w-trek`
- Page mode: `https://da.live/app/aemxsc/sc-studio/studio?app=https%3A%2F%2Fwknd-next-sc.vercel.app%2F%3Ftier%3Dpreview`
- To try a branch: push it and add `?ref=<branch>` (`/` in the name becomes `-`).
- No build step: AEM Code Sync serves `main` as it is. `npm test`, `npm run lint` and
  `npm run license:check` before a commit.
- WKND records autosave, so edit the throwaway site (`aemxsc/sc-studio-test`) when you try
  typing.
