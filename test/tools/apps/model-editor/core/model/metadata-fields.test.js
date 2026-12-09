/*
 * SC Model Editor: the model's own metadata fields, edited on Build under the shared Metadata,
 * kept as a component named on the root (x-metadata).
 */
import { describe, it } from 'node:test';
import { expect } from '../../expect.js';
import { parseSchema } from '../../../../../../tools/apps/model-editor/core/model/parse.js';
import { serializeSchema } from '../../../../../../tools/apps/model-editor/core/model/serialize.js';
import {
  CommandError, addMetadataFields, deleteDef, insertNode, renameDef,
} from '../../../../../../tools/apps/model-editor/core/model/commands.js';
import { createNode } from '../../../../../../tools/apps/model-editor/core/model/elements.js';
import { metadataDef } from '../../../../../../tools/apps/model-editor/core/model/query.js';
import { componentFor, pageFor, pageShows } from '../../../../../../tools/apps/model-editor/core/session/modes.js';

const HERO = { type: 'object', title: 'Hero', properties: { headline: { type: 'string', title: 'Headline' } } };

describe('metadata fields (SC Model Editor)', () => {
  it('adds them in one step: a component, named on the root, saved as x-metadata', () => {
    const { model } = parseSchema(HERO, { name: 'hero' });
    expect(metadataDef(model)).to.equal(null);
    const { model: next, defId } = addMetadataFields(model);
    const def = metadataDef(next);
    expect(def.id).to.equal(defId);
    expect(next.root.metadataFields).to.equal(def.name);
    expect(() => addMetadataFields(next)).to.throw(CommandError);
    const { model: withField } = insertNode(next, { parentId: def.node.id, node: createNode('text', { title: 'Job code' }) });
    const out = serializeSchema(withField);
    expect(out['x-metadata']).to.equal(def.name);
    expect(Object.keys(out.$defs[def.name].properties)).to.deep.equal(['jobCode']);
  });

  it('follows a rename of its component, and goes with it when the component is deleted', () => {
    let { model } = parseSchema(HERO, { name: 'hero' });
    ({ model } = addMetadataFields(model));
    const def = metadataDef(model);
    ({ model } = renameDef(model, { defId: def.id, name: 'regulatory' }));
    expect(model.root.metadataFields).to.equal('regulatory');
    expect(metadataDef(model).id).to.equal(def.id);
    ({ model } = deleteDef(model, { defId: def.id }));
    expect(model.root.metadataFields).to.equal(undefined);
    expect(serializeSchema(model)['x-metadata']).to.equal(undefined);
  });

  it('Build shows the metadata fields (they stay there when selected); Components opens on another component first', () => {
    let { model } = parseSchema({ ...HERO, $defs: { address: { type: 'object', title: 'Address', properties: { city: { type: 'string', title: 'City' } } } } }, { name: 'hero' });
    ({ model } = addMetadataFields(model));
    const def = metadataDef(model);
    ({ model } = insertNode(model, { parentId: def.node.id, node: createNode('text', { title: 'Job code' }) }));
    const field = metadataDef(model).node.children[0];
    const build = { mode: 'build' };
    expect(pageShows(model, field.id, build)).to.equal(true);
    expect(pageFor(model, field.id, build)).to.deep.equal(build);
    const address = model.defs.find((d) => d.name === 'address');
    expect(pageShows(model, address.node.children[0].id, build)).to.equal(false, 'another component is still edited on its page');
    expect(componentFor(model, null, null)).to.equal(address.id);
  });
});
