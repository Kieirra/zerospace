import { describe, expect, it } from 'vitest';
import { simulateBuild } from '../engine/engine.ts';
import { toBuild } from '../engine/engine.wiki-fixtures.ts';
import { runOnPage, toPageContext } from './optimizer.data-fixtures.ts';
import type { Build } from '../build-order.types.ts';

const LEGION = (id: string) => `the-legion/${id}`;
const TURRETS = ['flame-turret', 'gatling-gun', 'shield-generator', 'pulseforge-accelerator', 'bomb-bay', 'command-module'];

// Two Terror Tanks and a Dreadnought, their turrets clicked a minute late: Optimize brings them earlier (Mazar 2026-12-02).
const base = toBuild(
  'the-legion',
  null,
  [
    [LEGION('building/idal-conduit'), 20],
    [LEGION('building/barracks'), 40],
    [LEGION('building/idal-conduit'), 70],
    [LEGION('building/citadel'), 100],
    [LEGION('building/idal-conduit'), 130],
    [LEGION('building/terror-tower'), 160],
    [LEGION('building/idal-conduit'), 200],
    [LEGION('building/idal-conduit'), 210],
    [LEGION('building/terror-tank'), 230],
    [LEGION('building/idal-conduit'), 240],
    [LEGION('building/terror-tank'), 250],
    [LEGION('building/idal-conduit'), 270],
    [LEGION('building/dreadnought'), 290],
    [LEGION('upgrade/flame-turret'), 400],
    [LEGION('upgrade/gatling-gun'), 400],
    [LEGION('upgrade/shield-generator'), 420],
    [LEGION('upgrade/pulseforge-accelerator'), 440],
    [LEGION('upgrade/bomb-bay'), 460],
    [LEGION('upgrade/command-module'), 480],
  ],
  [...Array<string>(5).fill(LEGION('unit/legion-labourer')), ...Array<string>(6).fill(LEGION('unit/thrall'))],
);
// The Pulseforge Accelerator pinned on the second Terror Tank.
const build: Build = { ...base, timed: base.timed.map((step) => (step.uid === 'b17' ? { ...step, producerUid: 'b11' } : step)) };

const isTurret = (entityId: string) => TURRETS.some((id) => entityId === LEGION(`upgrade/${id}`));

// Each turret: its click, and the end of the unit of the lane it is installed on.
const toTurretClicks = (after: Build) => {
  const result = simulateBuild(after, toPageContext(after));
  const endOf = (stepUid: string) => result.orders.find((order) => order.stepUid === stepUid && order.occurrence === 0)?.endAt;
  return after.timed
    .filter(({ entityId }) => isTurret(entityId))
    .map((step) => {
      const order = result.orders.find(({ stepUid, occurrence }) => stepUid === step.uid && occurrence === 0);
      return { uid: step.uid, at: step.at, unitReadyAt: endOf(order?.laneId?.replace('lane:', '') ?? ''), laneId: order?.laneId };
    });
};

// Searched when the module loads: the search stays out of the 5 s of `it`, as in `optimizer.molten.data.test.ts`.
const cases = (['optimize', 'rework'] as const).map((mode) => ({ mode, after: runOnPage(build, mode).build ?? build }));

describe('Optimize and Rework on Legion turrets (Mazar 2026-12-02)', () => {
  it.each(cases)('$mode: should click every turret once its unit is out, never before', ({ after }) => {
    const clicks = toTurretClicks(after);

    expect(clicks).toHaveLength(6);
    for (const { at, unitReadyAt } of clicks) {
      expect(unitReadyAt).toBeDefined();
      expect(at).toBeGreaterThanOrEqual(Math.ceil(unitReadyAt ?? Infinity));
    }
  });

  it.each(cases)('$mode: should keep the turret pinned on its unit', ({ after }) => {
    expect(after.timed.find(({ uid }) => uid === 'b17')?.producerUid).toBe('b11');
    expect(toTurretClicks(after).find(({ uid }) => uid === 'b17')?.laneId).toBe('lane:b11');
  });

  it('should find a gain, so the turrets did move', () => {
    expect(cases.map(({ after }) => after === build)).toEqual([false, false]);
  });
});
