# SC Model Editor

The model editor for Structured Content, laid out like AEM's Content Fragment Model editor: data
types on the right, the model's fields as cards, Properties for the selected field.

```
https://da.live/app/aemxsc/sc-studio/tools/apps/model-editor/model-editor#/{org}/{site}
```

**Based on Adrian Kozma's Schema Editor** (adobe-rnd/aem-apps, branch `schemaed`, commit
`1d78e5c`, Apache-2.0). Everything below this section is his documentation and still applies.
Its **Image** element is his too: the SC SDK's shared image schema (SDK 0.7.0, ported from `schemaed` @ `73fce12`), saved as `{ "$ref": "https://headless.adobe.net/schemas/shared/image/versions/1.0.0" }` with `src` required and an option to require `alt`. It replaces our earlier Content Reference (`x-semantic-type: asset`) and David's image object; models that still use those open as text or a Group and keep the keywords unchanged.

SC Model Editor adds, in his structure and with tests:

| Content Fragment model | SC Model Editor | Stored as |
|---|---|---|
| Fragment Reference, Model Type | element **Fragment Reference**, allowed models from the site | string, `x-reference` (older: `x-semantic-type: reference`, still read) |
| Tags | element **Tags**, taxonomy sheet and category | array of strings, `x-taxonomy` (older: `x-semantic-type: tags`, still read) |
| Translatable, Unique | settings on text and number fields | `x-translatable`, `x-unique` |
| Asset metadata schema | **Governance model** on the model root | `x-governance` |
| Metadata fields | **Metadata fields** on the model root: a component whose fields are the model's own metadata; each field **Internal** or delivered | `x-metadata` (root), `x-internal` (field) |

Models are saved as **document schemas**, the Structured Content standard that Engineering's
Schema Editor writes (SC SDK 0.9): the shared Metadata (schema name, title) and the Data. The
editor edits the Data part, as before (`core/codeblock.js`, `metadata-schema.js` at the repo root).
| Data type names | Single line text, Multi line text, Enumeration, Composite, Multiple field… | (labels only) |

**From David Nuescheler's editor** (aemsites/sc-editor), the parts it does better:

| David's | SC Model Editor | Stored as |
|---|---|---|
| `oneOf` with `const` discriminators in his engine | element **Multiple field, several models**: pick components; **Add type fields** gives each one its fixed type | `items: { oneOf: [{ $ref }…] }`, each component with a `const` field |
| HTML rich text in his form | rich text **Stored as**: rich-text (SDK) or long-text + HTML (his) | `x-content-type: html` |
| His engine | saves check with the SC SDK first; for `oneOf`, which the SDK doesn't support yet, his engine decides | `core/model/hybrid-validate.js`, `tools/deps/sc-engine/` |

SC Studio runs models with `oneOf` on his engine too (`live.js`): a "pick the model, then Add"
control, entries named by their model.

The SC SDK ignores `x-` keywords, so annotated models stay valid for every SC tool. SC Studio
uses them (record and tag pickers, uniqueness warnings, a Governance tab), and so does the
GraphQL prototype (AEMXSC sc-hls-prototype). The proposal: `sc-hls-prototype/docs/annotations.md`.

Changes to Kozma's code: `core/model/{elements,parse,serialize,commands}.js`,
`core/dnd/targets.js` (a Tags entry is always text), `ui/panel/sections/fragments.js` (new),
`ui/panel/inspector.js`, `ui/author/card-info.js`, `ui/shared/icons.js` and three icons drawn to
match S2 (image, link, tag), user-facing "schema" → "model" where AEM says model. Tests:
`test/tools/apps/model-editor/core/model/annotations.test.js` (new) and the conformance checker.

---

# Schema Editor (Adrian Kozma's documentation)

A visual editor for Document Authoring **Structured Content** schemas. Authors
build a schema by dragging elements (text, choice, number, date, group, list,
reusable components…) onto a canvas and setting their options in a tool panel.
The editor writes plain JSON Schema, limited to the subset Structured Content
supports (see the `da-sc-sdk` schema spec).

```
https://da.live/app/adobe-rnd/aem-apps/tools/apps/model-editor/schema-editor#/{org}/{site}
```

## How to use

### Browse (`#/{org}/{site}`)

Lists the site's schemas in columns: title, name, contents (field and component counts, plus
issues) and last modified.
Search, **Sort** and **New** sit in the top bar (the same 48px bar as the editor, as on
the da.live browse page); use a row's menu to open, duplicate, copy the JSON or delete.
The gear at the end of the bar opens the site dialog, to switch to another site. On a phone-width canvas search and **Sort** move to a second row of the bar; in the editor, the Build/Components/Schema switch does the same.
**Sort** lists every order (title, name or last modified, either way); clicking the Title,
Name or Modified heading also sorts by it, newest/Z-A first, and again reverses it.
**New** starts a schema from blank or from pasted JSON.

### Author (`#/{org}/{site}/{name}`)

- **Build**: the schema as nested cards, each led by its type icon, with
  its element and constraints at a glance. Drag cards to reorder or move
  them between groups; a blue hint on the insertion line, the highlighted
  item or the edge of an empty area tells what the drop does (Insert here,
  Move here, Replace). Select a
  card to edit it. A component used as a field
  wears the component colour, indigo, on its icon and the line along its
  fields; its type reads `Component: Address · used in 2 cases` (a narrow canvas
  drops the part after the dot). Its own settings (label, key, required…)
  are edited here, but its fields are only a preview: folded at first,
  greyed out and locked (with a lock icon), without menus or dragging.
  The Expand all switch above the tree opens them
  too. A component is edited only on the Components
  page: **Edit component** in the use's menu, double-clicking the use, or
  double-clicking (or Enter on) one of its fields opens it there, with that
  field selected. Fields move only within their own tree, never into or out
  of a component: a drag over a use's fields outlines them in orange, with
  "Address is a component. Edit it on the Components page." A component can't contain itself, directly or through
  others: forms can't render recursive schemas. On a narrow canvas (beside the chat), a card keeps
  only its Required and Read-only flags and counts the rest ("+2"); hover the
  count for the full list.
- **Components**: one component (`$defs`) at a time, as an editable tree in
  the same cards, so a component can use other components. The Components
  panel, the first tab on this page and brought forward on arriving here,
  switches component and starts a new one with **New**. With none
  yet, the page explains what a component is and offers **New
  component**. Opening a component from anywhere (the panel, an issue in an unused
  component) shows it here; switching here with a use selected in Build
  shows its component, otherwise the last one shown.
- **Schema**: the whole schema as JSON text, to edit by hand or paste into.
  Valid text applies as you type (one undo step per burst, so the header's
  Undo works here too); fields keep their identity by key, so the selection
  and Build's state survive. Invalid text is reported after a short pause or
  on leaving the editor, with the line marked, and listed in Issues as a
  **Schema JSON** issue that blocks saving (clicking it returns to the line);
  the schema keeps its last valid version until it is fixed, and the text
  waits for you if you switch pages without changing anything else. Here
  Issues names each element by its place in the JSON
  (`/$defs/Card/properties/title`) and gives every issue's line and column
  in the text; clicking either jumps to that line, flashes it and puts the caret there.
  Enter keeps the indent; **Format** reindents
  it and the copy button copies it. The panel shows only Issues, and clicking
  one opens its page.
- **Tool panel** (right): 320–400px wide, following the window; below 720px it
  overlays the canvas, under the header so Save and Undo stay in reach. A schema
  opens on Elements.
  - **Elements**: drag an element onto the schema to add it; clicking one
    adds nothing (with the keyboard, Enter adds it at the selection).
  - **Properties**: the selected element, as settings or as JSON (the view
    switch in the header's corner). **Settings**: label, key, description,
    required, and its options (length, pattern, range, choices, list
    limits…). A key another field in the same group uses isn't applied: the
    field says so until you pick another (Escape reverts); a field of a component says which component it belongs to,
    and a component lists where it is used, each a link back to that use.
    **JSON**: its JSON as saved, with a copy button. A component use is
    saved as a reference (`$ref`), so it shows the reference and then the
    component's JSON.
    Clicking or editing an element on the canvas, or adding one, brings Properties
    forward (a new element is also selected and scrolled into view, and Properties
    opens with its label focused and selected, ready to type over).
  - **Components**: reusable definitions (`$defs`) and in how many cases each
    is used; opening one shows it on the Components page, where the one shown
    is highlighted. Use one as a field from Elements. The first tab on the
    Components page; not offered in Build, which has the Components page.
  - **Issues**: everything the editor or the SC SDK flags, grouped by element
    and named by its labels (`Card › Title`).
- **Build / Components / Schema**: the header's pages. The whole file's JSON is the
  schema's own Properties › JSON (click the title to select it), and editable on Schema.
- Undo / redo (⌘Z / ⇧⌘Z) and Save (⌘S). Saving is blocked while there are issues
  (warnings and notes don't block it).
- The header and the tool panel use the da.live canvas chrome: a fixed 48px bar
  (`ui/shared/bar.css`, shared with browse) that never wraps, the panel's close
  button and the header's reopen toggle in the same spot, so opening or closing
  the chat or the panel moves nothing.

### AI assistant

When the shell offers the DA chat to the app, the editor adds:

- **Chat toggle** (top-left of the header, as in the da.live canvas): opens the
  chat with the schema as context (and the unsaved draft, if any). Browse shows
  the same toggle at the start of its bar, with the site's schemas folder as context.
  Hidden while the chat is open on shells that report panel visibility
  (`capabilities.panelVisibility`), so only the chat's own close button shows.
- **Fix with AI** (Issues): sends the issues and the draft to the assistant.
- **New → With AI…** (browse): asks the assistant to create a schema.

After each completed assistant turn, the editor reloads the schema (the change
can be undone) and browse reloads its list. The chat is only available when the
app runs as a site app (`/app/{org}/{site}/…` matching the context) with the EW
chat enabled; otherwise these actions are hidden.

## Storage

Schemas are stored as DA documents, one per schema, compatible with the
previous schema editor:

```
/{org}/{site}/.da/forms/schemas/{name}.html
```

The JSON Schema sits in a code block of the document (`core/codeblock.js`).

## Architecture

The code has three layers:

- **`core/`** holds all the logic. It is pure (no DOM, no network) and unit
  tested.
- **`adapters/`** talk to DA, the SC SDK and the shell.
- **`ui/`** holds the Lit views. They dispatch commands to one `SchemaStore`
  and have no editing rules of their own.

Start with the [developer guide](docs/README.md). It covers the mental model
and the rules. The [spec](docs/spec.md) covers the model, the JSON Schema
mapping, validation and storage. [Recipes](docs/recipes.md) explain how to
extend the editor.

### Dependencies

- [nx2](https://github.com/adobe/da-nx/tree/main/nx2) shared components and
  styles, loaded from `da.live`. Always import them as
  ``await import(`${getNx2()}/…`)`` (`ui/shared/nx.js`), never by a literal
  URL; lint enforces this. nx2 is expected to become nx, and then only
  `getNx2` changes.
- The Structured Content SDK's `validateSchema`, bundled with the app in
  `tools/deps/da-sc-sdk` from the pinned `@adobe/da-sc-sdk` devDependency.
- The DA app SDK: `https://da.live/nx/utils/sdk.js` (token, context, chat).

## Development

```sh
npx eslint tools/apps/model-editor test/tools/apps/model-editor
npx stylelint "tools/apps/model-editor/**/*.css"
node --test "test/tools/apps/model-editor/**/*.test.js"
```

Run `aem up` and open the app with `?ref=local&nxver=2`:

```
https://da.live/app/adobe-rnd/aem-apps/tools/apps/model-editor/schema-editor?ref=local&nxver=2#/{org}/{site}
```
