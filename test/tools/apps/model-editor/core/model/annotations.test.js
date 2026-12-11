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
    image: { $ref: 'https://headless.adobe.net/schemas/shared/image/versions/1.0.0', title: 'Image', required: ['alt'] },
    safetyInfo: {
      type: 'string', title: 'ISI', 'x-reference': { schemas: ['safety-info'] },
    },
    areas: {
      type: 'array',
      title: 'Areas',
      'x-taxonomy': { path: '/taxonomy', category: 'therapeutic-area' },
      items: { type: 'string', title: 'Area' },
    },
    dose: { type: 'number', title: 'Dose', 'x-unique': false },
  },
};

const child = (model, key) => model.root.children.find((c) => c.key === key);

describe('Content Fragment annotations (SC Model Editor)', () => {
  it('keeps a retired Content Reference (x-semantic-type asset) untouched, as extras', () => {
    const legacy = {
      type: 'object',
      title: 'Drug',
      properties: {
        image: {
          type: 'string', title: 'Image', 'x-semantic-type': 'asset', 'x-asset': { types: ['image'] },
        },
      },
    };
    const { model } = parseSchema(legacy, { name: 'drug' });
    expect(serializeSchema(model)).to.deep.equal(legacy);
    expect(child(model, 'image')).to.include({ kind: 'string', variant: 'text' });
    expect(child(model, 'image').extras).to.deep.equal({ 'x-semantic-type': 'asset', 'x-asset': { types: ['image'] } });
  });

  it('round-trips every annotation unchanged, as modelled fields, not extras', () => {
    const { model } = parseSchema(DRUG, { name: 'drug' });
    expect(serializeSchema(model)).to.deep.equal(DRUG);
    expect(model.root.governance).to.equal('hls-governance');
    expect(child(model, 'ndc')).to.include({ unique: true });
    expect(child(model, 'summary')).to.include({ translatable: true, variant: 'rich-text' });
    expect(child(model, 'image')).to.include({ kind: 'shared', variant: 'image', sharedVersion: '1.0.0' });
    expect(child(model, 'image').requiredProperties).to.deep.equal(['alt']);
    expect(child(model, 'safetyInfo').refSchemas).to.deep.equal(['safety-info']);
    expect(child(model, 'areas')).to.include({ variant: 'tags', taxonomyCategory: 'therapeutic-area' });
    [model.root, ...model.root.children].forEach((n) => expect(n.extras).to.equal(undefined));
  });

  it('the model\'s metadata fields (x-metadata on the root, x-internal on fields) round-trip and edit', () => {
    const CITIZEN = {
      type: 'object',
      title: 'Citizen',
      'x-metadata': 'regulatory',
      properties: { name: { type: 'string', title: 'Name' } },
      $defs: {
        regulatory: {
          type: 'object',
          title: 'Regulatory',
          properties: {
            jobCode: { type: 'string', title: 'Job code' },
            reviewStatus: {
              type: 'string', title: 'Review status', enum: ['draft', 'approved'], 'x-internal': true,
            },
            approved: { type: 'boolean', title: 'Approved', 'x-internal': true },
          },
        },
      },
    };
    let { model } = parseSchema(CITIZEN, { name: 'citizen' });
    expect(serializeSchema(model)).to.deep.equal(CITIZEN);
    expect(model.root.metadataFields).to.equal('regulatory');
    const fields = model.defs[0].node.children;
    expect(fields.find((f) => f.key === 'reviewStatus').internal).to.equal(true);
    [model.root, ...fields].forEach((n) => expect(n.extras).to.equal(undefined));

    const jobCode = fields.find((f) => f.key === 'jobCode');
    ({ model } = updateNode(model, { nodeId: jobCode.id, patch: { internal: true } }));
    ({ model } = updateNode(model, { nodeId: model.root.id, patch: { metadataFields: undefined } }));
    const out = serializeSchema(model);
    expect(out.$defs.regulatory.properties.jobCode['x-internal']).to.equal(true);
    expect(out['x-metadata']).to.equal(undefined);
    expect(specProblems(out)).to.deep.equal([]);
  });

  it('reads an older Reference and Tags (x-semantic-type) and saves them as the SDK expects', () => {
    const older = {
      type: 'object',
      title: 'T',
      properties: {
        isi: {
          type: 'string', title: 'ISI', 'x-semantic-type': 'reference', 'x-reference': { schemas: ['safety-info'] },
        },
        areas: {
          type: 'array', title: 'Areas', 'x-semantic-type': 'tags', items: { type: 'string', title: 'Area' },
        },
      },
    };
    const { model } = parseSchema(structuredClone(older));
    expect(child(model, 'isi')).to.include({ variant: 'reference' });
    expect(child(model, 'areas')).to.include({ variant: 'tags' });
    const out = serializeSchema(model);
    expect(out.properties.isi).to.deep.equal({ type: 'string', title: 'ISI', 'x-reference': { schemas: ['safety-info'] } });
    expect(out.properties.areas).to.deep.equal({
      type: 'array', title: 'Areas', items: { type: 'string', title: 'Area' }, 'x-taxonomy': {},
    });
    expect(specProblems(out)).to.deep.equal([]);
  });

  it('keeps malformed annotations as they are, as extras', () => {
    const odd = {
      type: 'string', title: 'X', 'x-unique': 'yes', 'x-reference': 'drug',
    };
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

/* ---- David Nuescheler's schema features (SC Model Editor) ---- */
import { validateSchema as sdkValidate } from '@adobe/da-sc-sdk';
import { validateSchema as davidValidate, createEngine as davidEngine } from '../../../../../../tools/deps/sc-engine/index.js';
import { hybridValidator } from '../../../../../../tools/apps/model-editor/core/model/hybrid-validate.js';
import { lint } from '../../../../../../tools/apps/model-editor/core/model/lint.js';

const PAGE = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  type: 'object',
  title: 'Page',
  properties: {
    hero: {
      type: 'object',
      title: 'Hero image',
      'x-semantic-type': 'image',
      required: ['src'],
      properties: {
        src: { type: 'string', title: 'Image URL' },
        alt: { type: 'string', title: 'Alt text' },
      },
    },
    intro: {
      type: 'string', title: 'Intro', 'x-semantic-type': 'long-text', 'x-content-type': 'html',
    },
    sections: {
      type: 'array',
      title: 'Sections',
      items: { title: 'Section', oneOf: [{ $ref: '#/$defs/stat' }, { $ref: '#/$defs/quote' }] },
    },
  },
  $defs: {
    stat: {
      type: 'object',
      title: 'Stat',
      properties: { type: { type: 'string', title: 'Type', const: 'stat' }, value: { type: 'string', title: 'Value' } },
    },
    quote: {
      type: 'object',
      title: 'Quote',
      properties: { type: { type: 'string', title: 'Type', const: 'quote' }, quote: { type: 'string', title: 'Quote' } },
    },
  },
};

describe("David's schema features (SC Model Editor)", () => {
  it('round-trips his older image object, his HTML rich text and a list with several models', () => {
    const { model } = parseSchema(PAGE, { name: 'page' });
    expect(serializeSchema(model)).to.deep.equal(PAGE);
    // David's image type is retired for Adrian Kozma's shared Image: an older one stays a Group
    expect(child(model, 'hero')).to.include({ kind: 'object' });
    expect(child(model, 'hero').extras).to.deep.equal({ 'x-semantic-type': 'image' });
    expect(child(model, 'intro')).to.include({ variant: 'rich-text', htmlHint: true });
    const sections = child(model, 'sections');
    expect(sections).to.include({ variant: 'mixed', item: null, itemTitle: 'Section' });
    expect(sections.choices.map((id) => model.defs.find((d) => d.id === id).name)).to.deep.equal(['stat', 'quote']);
    expect(lint(model).filter((i) => i.severity === 'error')).to.deep.equal([]);
  });

  it('the SDK rejects the list, David\'s engine accepts it, so the editor saves it', () => {
    expect(sdkValidate({ schema: PAGE }).valid).to.equal(false);
    expect(davidValidate({ schema: PAGE }).valid).to.equal(true);
    expect(hybridValidator(sdkValidate, davidValidate)({ schema: PAGE }).valid).to.equal(true);
    const broken = { ...PAGE, properties: { ...PAGE.properties, bad: { type: 'null', title: 'B' } } };
    expect(hybridValidator(sdkValidate, davidValidate)({ schema: broken }).valid, 'other SDK issues still block').to.equal(false);
  });

  it('a list with several models needs two components that tell themselves apart', () => {
    const { model } = parseSchema({
      ...PAGE,
      $defs: { ...PAGE.$defs, quote: { ...PAGE.$defs.quote, properties: { quote: { type: 'string', title: 'Quote' } } } },
    }, { name: 'page' });
    expect(lint(model).map((i) => i.code)).to.include('mixed-discriminator');
    const one = updateNode(model, { nodeId: child(model, 'sections').id, patch: { choices: [model.defs[0].id] } }).model;
    expect(lint(one).map((i) => i.code)).to.include('mixed-choices');
  });

  it("records of it work in David's engine: pick a model per entry", () => {
    const engine = davidEngine({ schema: PAGE, document: { metadata: { schemaName: 'page' }, data: { sections: [] } } });
    engine.addItem('/data/sections', 1);
    engine.setField('/data/sections/0/quote', 'Fewer side effects.');
    expect(engine.getState().document.data.sections).to.deep.equal([{ type: 'quote', quote: 'Fewer side effects.' }]);
    expect(engine.getState().model.root.children[2].itemVariants).to.deep.equal(['Stat', 'Quote']);
  });

  it('a component used by a list counts as used', async () => {
    const { refUsages } = await import('../../../../../../tools/apps/model-editor/core/model/query.js');
    const { model } = parseSchema(PAGE, { name: 'page' });
    expect(refUsages(model, model.defs[0].id).length).to.equal(1);
  });
});

describe('Add type fields (SC Model Editor)', () => {
  it('gives each chosen component a read-only type const, and David accepts the result', async () => {
    const { addDiscriminators } = await import('../../../../../../tools/apps/model-editor/core/model/commands.js');
    const strip = (def) => ({ ...def, properties: Object.fromEntries(Object.entries(def.properties).filter(([k]) => k !== 'type')) });
    const bare = { ...PAGE, $defs: { stat: strip(PAGE.$defs.stat), quote: strip(PAGE.$defs.quote) } };
    let { model } = parseSchema(bare, { name: 'page' });
    expect(lint(model).map((i) => i.code)).to.include('mixed-discriminator');
    ({ model } = addDiscriminators(model, { nodeId: child(model, 'sections').id }));
    const out = serializeSchema(model);
    expect(out.$defs.stat.properties.type).to.deep.equal({
      type: 'string', title: 'Type', default: 'stat', readOnly: true, const: 'stat',
    });
    expect(lint(model).map((i) => i.code)).to.not.include('mixed-discriminator');
    expect(davidValidate({ schema: out }).valid).to.equal(true);
  });
});
