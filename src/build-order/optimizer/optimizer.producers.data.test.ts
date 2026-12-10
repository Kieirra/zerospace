import { describe, expect, it } from 'vitest';
import { simulateBuild } from '../engine/engine.ts';
import { toBeforeAfter } from './before-after/before-after.helpers.ts';
import { toAddedUids } from './hooks/use-optimizer.helpers.ts';
import { runOnLegion, toLegionContext, toLegionLoop } from './optimizer.data-fixtures.ts';
import { toBaseDeadlines, toScore } from './optimizer.score.ts';
import { toWeights } from './optimizer.weights.ts';
import type { Build } from '../build-order.types.ts';

const CONDUIT = 'the-legion/building/idal-conduit';
const BESTIARY = 'the-legion/building/bestiary';
const EXALTED = 'the-legion/unit/exalted';

// One Bestiary loops Exalted until an expand at 7:00: the Hexite piles up.
const oneBestiary = toLegionLoop([[CONDUIT, 20], [BESTIARY, 40], ['the-legion/building/garrison-tower', 420]], 4, EXALTED);

const readyCount = (build: Build, entityId: string) =>
  simulateBuild(build, toLegionContext(build)).orders.filter((order) => order.entityId === entityId && order.endAt !== null).length;

// Each Idal Conduit Rework added whose build scores as well without it.
const toUselessConduits = (original: Build, reworked: Build) => {
  const context = toLegionContext(original);
  const before = simulateBuild(original, context);
  const scoreOf = (build: Build) =>
    toScore({ ...simulateBuild(build, context), isValid: true }, before.endTime, toWeights(context), toBaseDeadlines(before, context.catalog));
  const added = new Set(toAddedUids(original, reworked));
  return reworked.timed
    .filter(({ uid, entityId }) => added.has(uid) && entityId === CONDUIT)
    .filter(({ uid }) => scoreOf({ ...reworked, timed: reworked.timed.filter((step) => step.uid !== uid) }) >= scoreOf(reworked));
};

describe('Rework adds a Bestiary on the real data (US-010, lot 9)', () => {
  const reworked = runOnLegion(oneBestiary, 'rework');

  it('should add a Bestiary that loops Exalted, more Exalted ready at 3:00 and 5:00', () => {
    const copy = reworked.timed.find(({ entityId, uid }) => entityId === BESTIARY && uid !== 'b2');
    const context = toLegionContext(oneBestiary);
    const runs = { before: simulateBuild(oneBestiary, context), after: simulateBuild(reworked, context) };
    const { rows } = toBeforeAfter({ mode: 'rework' }, toAddedUids(oneBestiary, reworked).length, runs, context);

    expect(reworked.queued.some(({ entityId, producerUid, repeat }) => entityId === EXALTED && producerUid === copy?.uid && repeat)).toBe(true);
    expect(readyCount(reworked, EXALTED)).toBeGreaterThan(readyCount(oneBestiary, EXALTED));
    expect(rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Bestiary', before: '×1', sense: 'better' }),
        expect.objectContaining({ label: 'Exalted at 3:00 / 5:00', sense: 'better' }),
      ]),
    );
  });

  it('should add no Idal Conduit the cap does not need', () => {
    expect(toUselessConduits(oneBestiary, reworked)).toEqual([]);
  });
});
