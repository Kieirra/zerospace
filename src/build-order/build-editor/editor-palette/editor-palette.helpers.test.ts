import { describe, expect, it } from 'vitest';
import { known, unknown } from '../../engine/engine.fixtures.ts';
import { createSimulationContext, simulateBuild } from '../../engine/engine.ts';
import { getCatalog, toBuild, toRealContext } from '../../engine/engine.wiki-fixtures.ts';
import { toTargetUids } from '../build-editor.targets.ts';
import { INITIAL_EDITOR_STATE, editorReducer } from '../build-editor.reducer.ts';
import { toAddAction, toTurretAddition } from './editor-palette.helpers.ts';
import type { Build } from '../../build-order.types.ts';

// A turret added by a click (Mazar 2026-11-21). Barracks b1, Citadel b2, Terror Tower b3, Terror Tanks from b4; a full
// bank: a turret takes 20 s.
const FLAME = 'the-legion/upgrade/flame-turret';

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

const additionOf = (build: Build, selectedStepUid: string | null = null) => {
  const context = createSimulationContext(build, getCatalog('the-legion'), null);
  const result = simulateBuild(build, {
    ...context,
    values: { ...context.values, startingHexite: known(5000), startingFlux: known(5000), startingSupply: unknown() },
  });
  const turret = context.catalog.get(FLAME);
  if (!turret) throw new Error('No Flame Turret');
  const readyAt = (uid: string) => result.lanes.find(({ id }) => id === `lane:${uid}`)?.readyAt ?? 0;
  return { addition: toTurretAddition(turret, build, context.catalog, result, selectedStepUid), readyAt };
};

describe('toTurretAddition', () => {
  it('should click the first turret when its Terror Tank is ready, in Auto', () => {
    const { addition, readyAt } = additionOf(toLegionBuild(1));

    expect(addition).toEqual({ at: readyAt('b4') });
  });

  it('should click the next one when the Terror Tank is ready too: its turrets are installed in parallel', () => {
    const { addition, readyAt } = additionOf(toLegionBuild(1, [[150]]));

    expect(addition).toEqual({ at: readyAt('b4') });
  });

  it('should pin the turret on the selected Terror Tank when it has a place left', () => {
    const { addition, readyAt } = additionOf(toLegionBuild(2, [[150, 'b5']]), 'b5');

    expect(addition).toEqual({ at: readyAt('b5'), producerUid: 'b5' });
  });

  it('should go to Auto when the selected Terror Tank is full, on the first one with a place left', () => {
    const { addition, readyAt } = additionOf(toLegionBuild(2, [[150, 'b5'], [150, 'b5'], [150, 'b5'], [150, 'b5']]), 'b5');

    expect(addition).toEqual({ at: readyAt('b4') });
  });

  it('should fall back to the latest click of the build without any place left', () => {
    const { addition } = additionOf(toLegionBuild(1, [[150], [150], [150], [300]]));

    expect(addition).toEqual({ at: 300 });
  });

  it('should put a Dreadnought turret on the Dreadnought, never on a Terror Tank', () => {
    const base = toLegionBuild(1);
    const build = { ...base, timed: [...base.timed, { uid: 'b5', entityId: 'the-legion/building/dreadnought', at: 150 }] };
    const context = createSimulationContext(build, getCatalog('the-legion'), null);
    const result = simulateBuild(build, {
      ...context,
      values: { ...context.values, startingHexite: known(5000), startingFlux: known(5000), startingSupply: unknown() },
    });
    const bombBay = context.catalog.get('the-legion/upgrade/bomb-bay');
    if (!bombBay) throw new Error('No Bomb Bay');
    const dreadnoughtReady = result.lanes.find(({ id }) => id === 'lane:b5')?.readyAt ?? 0;

    expect(toTurretAddition(bombBay, build, context.catalog, result, 'b4')).toEqual({ at: Math.ceil(dreadnoughtReady) });
  });
});

const EXALTED = 'the-legion/unit/exalted';
const BARRACKS = 'the-legion/building/barracks';

const click = (build: Build, entityId: string, isAutoRequires: boolean) => {
  const context = toRealContext(build);
  const entity = context.catalog.get(entityId);
  if (!entity) throw new Error(entityId);
  const action = toAddAction(entity, build, context, null, isAutoRequires);
  const next = action && editorReducer({ ...INITIAL_EDITOR_STATE, build }, action).build;
  if (!next) throw new Error(`Nothing added for ${entityId}`);
  return { action, build: next };
};

// In their order: the order of the clicks.
const targetsOf = (build: Build) =>
  toTargetUids(build).map((uid) => [...build.timed, ...build.queued].find((step) => step.uid === uid)?.entityId);

describe('Add requirements and ★ targets (US-010, lot 8)', () => {
  const empty = toBuild('the-legion', null, []);

  // Kieirra 2026-11-30: a ★ only comes from the right-click menu.
  it('should mark nothing, neither the step of the card nor its chain', () => {
    const { action, build } = click(empty, EXALTED, true);

    expect(action?.type).toBe('add-chain');
    expect([...build.timed, ...build.queued].length).toBeGreaterThan(2);
    expect(targetsOf(build)).toEqual([]);
  });

  it('should mark nothing for a card with nothing missing either, a unit or a building', () => {
    const first = click(empty, EXALTED, true).build;
    const second = click(first, EXALTED, true);
    const building = click(second.build, BARRACKS, true);

    expect(second.action?.type).toBe('add-queued');
    expect(building.action?.type).toBe('add-timed');
    expect(targetsOf(building.build)).toEqual([]);
  });

  it('should mark nothing without Add requirements', () => {
    const { action, build } = click(empty, BARRACKS, false);

    expect(action).toEqual({ type: 'add-timed', entityId: BARRACKS, at: 0 });
    expect(targetsOf(click(build, EXALTED, false).build)).toEqual([]);
  });
});
