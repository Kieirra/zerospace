import { describe, expect, it } from 'vitest';
import { INITIAL_EDITOR_STATE, editorReducer } from '../build-editor/build-editor.reducer.ts';
import { toBuildScope } from '../engine/engine.placement.ts';
import { simulateReal, toBuild, toRealContext } from '../engine/engine.wiki-fixtures.ts';
import { toRequiredChain, toTechDepth, withFluxHarvesters } from './catalog.requires.ts';

const empty = toBuild('the-legion', null, []);
const context = toRealContext(empty);
const get = (id: string) => {
  const entity = context.catalog.get(id);
  if (!entity) throw new Error(`No entity ${id}`);
  return entity;
};

describe('Chain of requirements on the real data (US-010)', () => {
  it('should give the buildings of a Terror Tank from an empty Legion build, in their order', () => {
    const { available } = toBuildScope(empty, context.catalog);

    expect(toRequiredChain(get('the-legion/building/terror-tank'), available, context)).toEqual([
      'the-legion/building/idal-conduit',
      'the-legion/building/barracks',
      'the-legion/building/citadel',
      'the-legion/building/terror-tower',
    ]);
  });

  it('should give a tech depth of 1 to the Thrall and 3 to the Terror Tank', () => {
    expect(toTechDepth(get('the-legion/unit/thrall'), context)).toBe(1);
    expect(toTechDepth(get('the-legion/building/terror-tank'), context)).toBe(3);
  });

  it('should add a node of harvesters before the Citadel, so that the whole chain of a Terror Tank starts', () => {
    const build = { ...toBuild('the-legion', 'free-corsairs', []), heroId: 'the-legion/hero/galavax' };
    const tank = get('the-legion/building/terror-tank');
    const chain = toRequiredChain(tank, toBuildScope(build, context.catalog).available, context) ?? [];
    const entityIds = withFluxHarvesters([...chain, tank.id], build, context.catalog);
    const added = editorReducer({ ...INITIAL_EDITOR_STATE, build }, { type: 'add-chain', entityIds, at: 0, catalog: context.catalog }).build;
    if (!added) throw new Error('No build');

    expect(entityIds).toEqual([
      'the-legion/building/idal-conduit',
      'the-legion/building/barracks',
      ...Array(3).fill('the-legion/unit/legion-labourer'),
      'the-legion/building/citadel',
      'the-legion/building/terror-tower',
      tank.id,
    ]);
    expect(simulateReal(added).diagnostics.filter(({ code }) => code === 'never-starts' || code === 'missing-requirement')).toEqual([]);
  });

  it('should add no harvester when the build has one already', () => {
    const build = toBuild('the-legion', null, [], ['the-legion/unit/legion-labourer']);

    expect(withFluxHarvesters(['the-legion/building/citadel'], build, context.catalog)).toEqual(['the-legion/building/citadel']);
  });
});
