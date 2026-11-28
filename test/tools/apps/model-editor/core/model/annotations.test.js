/*
 * SC Model Editor: Content Fragment features as x- annotations (asset and fragment references,
 * tags, translatable, unique, governance) survive parse → edit → serialize, and edits to them
 * stay inside the shapes the checker allows.
 */
import { describe, it } from 'node:test';
import { expect } from '../../expect.js';
import { parseSchema } from '../../../../../../tools/apps/model-editor/core/model/parse.js';
import { serializeSchema } from '../../../../../../tools/apps/model-editor/core/model/serialize.js';
import {
  CommandError, changeElement, insertNode, removeNode, updateNode,
} from '../../../../../../tools/apps/model-editor/core/model/commands.js';
import { createNode } from '../../../../../../tools/apps/model-editor/core/model/elements.js';
import { specProblems } from './conformance.js';

const DRUG = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  title: 'Drug',
  'x-governance': 'hls-governance',
  required: ['ndc'],
  properties: {
    ndc: {
      type: 'string', title: 'NDC', pattern: '^[0-9]{4,5}-[0-9]{3,4}$', 'x-unique': true,
    },
    summary: {
      type: 'string', title: 'Summary', 'x-semantic-type': 'rich-text', 'x-translatable': true,
    },
    image: {
      type: 'string', title: 'Image', 'x-semantic-type': 'asset', 'x-asset': { types: ['image'] },
    },
    safetyInfo: {
      type: 'string', title: 'ISI', 'x-semantic-type': 'reference', 'x-reference': { schemas: ['safety-info'] },
    },
    areas: {
      type: 'array',
      title: 'Areas',
      'x-semantic-type': 'tags',
      'x-taxonomy': { path: '/taxonomy', category: 'therapeutic-area' },
      items: { type: 'string', title: 'Area' },
    },
    dose: { type: 'number', title: 'Dose', 'x-unique': false },
  },
};

const child = (model, key) => model.root.children.find((c) => c.key === key);

describe('Content Fragment annotations (SC Model Editor)', () => {
  it('round-trips every annotation unchanged, as modelled fields, not extras', () => {
    const { model } = parseSchema(DRUG, { name: 'drug' });
    expect(serializeSchema(model)).to.deep.equal(DRUG);
    expect(model.root.governance).to.equal('hls-governance');
    expect(child(model, 'ndc')).to.include({ unique: true });
    expect(child(model, 'summary')).to.include({ translatable: true, variant: 'rich-text' });
    expect(child(model, 'image').assetTypes).to.deep.equal(['image']);
    expect(child(model, 'safetyInfo').refSchemas).to.deep.equal(['safety-info']);
    expect(child(model, 'areas')).to.include({ variant: 'tags', taxonomyCategory: 'therapeutic-area' });
    [model.root, ...model.root.children].forEach((n) => expect(n.extras).to.equal(undefined));
  });

  it('keeps malformed annotations as they are, as extras', () => {
    const odd = { type: 'string', title: 'X', 'x-unique': 'yes', 'x-semantic-type': 'reference', 'x-reference': 'drug' };
    const { model } = parseSchema({ type: 'object', title: 'T', properties: { x: odd } });
    expect(child(model, 'x').extras).to.deep.equal({ 'x-unique': 'yes', 'x-reference': 'drug' });
    expect(serializeSchema(model).properties.x).to.deep.equal(odd);
  });

  it('edits annotations through updateNode and saves only well-formed ones', () => {
    let { model } = parseSchema(DRUG, { name: 'drug' });
    const id = (key) => child(model, key).id;
    ({ model } = updateNode(model, { nodeId: id('safetyInfo'), patch: { refSchemas: ['safety-info', 'medication-guide'] } }));
    ({ model } = updateNode(model, { nodeId: id('dose'), patch: { translatable: true } }));
    ({ model } = updateNode(model, { nodeId: model.root.id, patch: { governance: 'other-governance' } }));
    const out = serializeSchema(model);
    expect(out.properties.safetyInfo['x-reference'].schemas).to.deep.equal(['safety-info', 'medication-guide']);
    expect(out.properties.dose['x-translatable']).to.equal(true);
    expect(out['x-governance']).to.equal('other-governance');
    expect(specProblems(out)).to.deep.equal([]);
  });

  it('a Tags entry is always text: it cannot be replaced, moved, changed or removed', () => {
    const { model } = parseSchema(DRUG, { name: 'drug' });
    const tags = child(model, 'areas');
    expect(() => insertNode(model, { parentId: tags.id, node: createNode('number'), replace: true })).to.throw(CommandError);
    expect(() => changeElement(model, { nodeId: tags.item.id, element: 'number' })).to.throw(CommandError);
    expect(() => removeNode(model, { nodeId: tags.item.id })).to.throw(CommandError);
  });

  it('switching to Tags gives a text entry; to a Fragment Reference, no allowed models yet', () => {
    let { model } = parseSchema(DRUG, { name: 'drug' });
    ({ model } = changeElement(model, { nodeId: child(model, 'dose').id, element: 'tags' }));
    expect(child(model, 'dose').item).to.include({ kind: 'string' });
    ({ model } = changeElement(model, { nodeId: child(model, 'ndc').id, element: 'reference' }));
    expect(child(model, 'ndc').refSchemas).to.deep.equal([]);
    expect(specProblems(serializeSchema(model))).to.deep.equal([]);
  });
});
