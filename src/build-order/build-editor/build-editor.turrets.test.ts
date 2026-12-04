import { describe, expect, it } from 'vitest';
import { known, unknown } from '../engine/engine.fixtures.ts';
import { createSimulationContext, simulateBuild } from '../engine/engine.ts';
import { getCatalog, toBuild } from '../engine/engine.wiki-fixtures.ts';
import { toClipboardSteps, toDuplicatedSteps, toPastedSteps } from './build-editor.clipboard.ts';
import { INITIAL_EDITOR_STATE, editorReducer } from './build-editor.reducer.ts';
import { REFUSED_DROP, toDropAction } from './hooks/use-editor-timeline-editing.helpers.ts';
import type { Build } from '../build-order.types.ts';

// Turrets in the editor (Mazar 2026-12-02). Barracks b1, Citadel b2, Terror Tower b3, Terror Tanks from b4; a full bank.
const FLAME = 'the-legion/upgrade/flame-turret';
const SIDE = getCatalog('the-legion');

const toLegionBuild = (tanks: number, turrets: [number, string?][] = []): Build => {
  const base = toBuild('the-legion', null, [
    ['the-legion/building/barracks', 0],
    ['the-legion/building/citadel', 40],
    ['the-legion/building/terror-tower', 90],
    ...Array.from({ length: tanks }, (): [string, number] => ['the-legion/building/terror-tank', 150]),
  ]);
  const added = turrets.map(([at, producerUid], index) => ({ uid: `b${base.timed.length + index + 1}`, entityId: FLAME, at, ...(producerUid && { producerUid }) }));
  return { ...base, timed: [...base.timed, ...added] };
};

const CATALOG = createSimulationContext(toLegionBuild(0), SIDE, null).catalog;

const simulate = (build: Build) => {
  const context = createSimulationContext(build, SIDE, null);
  return simulateBuild(build, {
    ...context,
    values: { ...context.values, startingHexite: known(5000), startingFlux: known(5000), startingSupply: unknown() },
  });
};

const dropFlame = (build: Build, laneId: string) =>
  toDropAction(build, simulate(build), CATALOG, { kind: 'entity', entityId: FLAME }, { t: 400, delta: 0, laneId }, new Set());

const remove = (build: Build, uids: string[]) => {
  const next = editorReducer({ ...INITIAL_EDITOR_STATE, build }, { type: 'remove-steps', uids, catalog: CATALOG }).build;
  if (!next) throw new Error('No build');
  return next;
};

describe('A turret card dropped on a unit', () => {
  it('should pin it on a Terror Tank with a place left', () => {
    expect(dropFlame(toLegionBuild(2, [[150, 'b4']]), 'lane:b4')).toEqual({ type: 'add-timed', entityId: FLAME, at: 400, producerUid: 'b4' });
  });

  it('should refuse it on a Terror Tank whose 4 places are taken, by pinned turrets or in Auto', () => {
    const pinned = toLegionBuild(2, [[150, 'b5'], [150, 'b5'], [150, 'b5'], [150, 'b5']]);
    const auto = toLegionBuild(2, [[150], [150], [150], [150]]);

    expect(dropFlame(pinned, 'lane:b5')).toBe(REFUSED_DROP);
    expect(dropFlame(auto, 'lane:b4')).toBe(REFUSED_DROP);
    // The other Terror Tank still takes it.
    expect(dropFlame(auto, 'lane:b5')).toMatchObject({ producerUid: 'b5' });
  });

  it('should put it in Auto on any other lane', () => {
    expect(dropFlame(toLegionBuild(1), 'lane:b1')).toEqual({ type: 'add-timed', entityId: FLAME, at: 400 });
  });
});

describe('Removing a Terror Tank', () => {
  it('should remove the turrets in Auto with the last Terror Tank of the build', () => {
    const build = remove(toLegionBuild(1, [[150], [200]]), ['b4']);

    expect(build.timed.map(({ entityId }) => entityId)).not.toContain(FLAME);
  });

  it('should keep the turrets in Auto while another Terror Tank is left, and remove the ones pinned on the removed one', () => {
    const build = remove(toLegionBuild(2, [[150], [200, 'b4']]), ['b4']);

    expect(build.timed.filter(({ entityId }) => entityId === FLAME).map(({ uid }) => uid)).toEqual(['b6']);
  });
});

describe('Copying a Terror Tank with its turrets', () => {
  // Terror Tank b4 with 4 turrets pinned on it, b5 to b8.
  const build = toLegionBuild(1, [[170, 'b4'], [170, 'b4'], [170, 'b4'], [170, 'b4']]);
  const uids = ['b4', 'b5', 'b6', 'b7', 'b8'];
  const toCopiedTank = (copied: Build) => copied.timed.find(({ uid, entityId }) => !uids.includes(uid) && entityId === 'the-legion/building/terror-tank')?.uid;

  it('should pin the copies of the turrets on the copy of the Terror Tank, duplicated', () => {
    const result = toDuplicatedSteps(build, uids, CATALOG);
    if (result.status !== 'ok') throw new Error('Not copied');
    const tank = toCopiedTank(result.build);

    expect(result.build.timed.filter(({ producerUid }) => producerUid === tank)).toHaveLength(4);
    expect(simulate(result.build).lanes.map(({ turrets }) => turrets?.count).filter((count) => count !== undefined)).toEqual([4, 4]);
  });

  it('should pin the copies of the turrets on the copy of the Terror Tank, pasted', () => {
    const result = toPastedSteps(build, toClipboardSteps(build, uids), { at: 300, laneUid: null }, CATALOG);
    if (result.status !== 'ok') throw new Error('Not pasted');
    const tank = toCopiedTank(result.build);

    expect(result.build.timed.filter(({ producerUid }) => producerUid === tank)).toHaveLength(4);
  });

  it('should keep a turret copied alone on its Terror Tank', () => {
    const result = toDuplicatedSteps(build, ['b5'], CATALOG);
    if (result.status !== 'ok') throw new Error('Not copied');

    expect(result.build.timed.filter(({ producerUid }) => producerUid === 'b4')).toHaveLength(5);
  });
});
