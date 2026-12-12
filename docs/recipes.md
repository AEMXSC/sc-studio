# SC Studio: recipes

How to extend Studio without breaking its layering (see the [rules](README.md#rules)). Put the
logic in `core/` and test it with `node --test`. Keep the views in `ui/` thin.

## Add a tool panel view

The panel on the right is `<sc-tool-panel>` (`ui/tool-panel/`), run by `ui/tool-panel/controller.js`. Its views
are elements of the page, slotted in when shown, so Studio's code and styles reach them.

1. **Build the view** as a Lit element in `ui/<view>/<view>.js` with its CSS beside it
   (`loadStyle(import.meta.url)`), drawn as EW's view of the same kind if EW has one. Name it
   `sc-<view>` and guard its `customElements.define`.
2. **Add it to the mode's views**, in tab order:
   - page mode: `views` in `ui/page/panels.js`;
   - record mode: the views `ui/info/controller.js` returns, or `startTools` in `studio.js`.

   Each is `{ id, label, el, onShow }`; `onShow` draws the view each time it is shown.
3. **Put its rules in `core/model/<view>.js`** with a test in `test/core/model/`.

## Add a field annotation

A model annotation changes how a field is edited in EW's form, never what is stored.

1. **Read it** in `annotatedFields` (`core/model/annotations.js`): give the field a `kind` or
   a flag. Test it in `test/core/model/annotations.test.js`.
2. **Draw it** in `<sc-form-fields>` (`ui/form/form-fields.js`), which extends EW's
   `<ew-form-fields>`: a branch in `_renderPrimitive` (or `_renderArray` for a list), built from
   EW's own field elements (`ew-form-input`, `ew-form-picker`, `ew-form-checkbox`…). Change the
   record only through `this._mutate((editor) => …)`.
3. **Load its data once per form** in `<sc-form>` (`ui/form/form.js`) and pass it down as a
   property; network loaders go in `adapters/site-data.js`.
4. **Document it** in [spec.md](spec.md#model-annotations).

Check the SDK and EW's form first: if they already handle a field, use theirs (as the shared
Image and File schemas use EW's asset field).

## Add a bus channel

1. **Add it** to `createRecordBus` (`core/session/bus.js`) with a JSDoc comment on its payload.
   `fooState` broadcasts and replays (`createChannel({ replay: true })`); `fooEvent` doesn't.
2. **Emit it** from `RecordStore` (`core/session/store.js`); test it in
   `test/core/session/store.test.js`.
3. **Subscribe** where the view is wired (`ui/form/live.js`), keeping the unsubscribe so `close()`
   removes it.

## Add a bridge message

`bridge.js` runs in customer apps, so its protocol (`v: 1`) only grows: never rename or remove
a message or a field.

1. **Send or handle it** in `bridge.js` (a classic script: no imports, no modules).
2. **Handle it in Studio** in `ui/page/bridge.js`'s message listener.
3. **Document it** in the comment at the top of `bridge.js` and in
   [spec.md](spec.md#the-bridge-page-mode).

## Add a channel URL token

1. **Fill it** in `fillChannel` (`core/model/channels.js`), with a test in `test/core/model/channels.test.js`.
2. **Document it** in [spec.md](spec.md#site-config) and in the repo README's channels table.

## Before you commit

```sh
npm test
npm run lint
npm run license:check
```

Then try the change on the branch in both modes (`?ref=<branch>`), on the WKND test records in
[eng-handoff.md](eng-handoff.md#test-it). WKND feeds live demos: typing saves, so undo, and
don't Send.
