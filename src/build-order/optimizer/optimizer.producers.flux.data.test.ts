import { describe, expect, it } from 'vitest';
import { simulateBuild } from '../engine/engine.ts';
import { runOnLegion, toLegionContext, toLegionLoop } from './optimizer.data-fixtures.ts';
import type { Build } from '../build-order.types.ts';

const CONDUIT = 'the-legion/building/idal-conduit';
const BARRACKS = 'the-legion/building/barracks';
const BESTIARY = 'the-legion/building/bestiary';
const DISCIPLE = 'the-legion/unit/dark-disciple';
const OPENING: [string, number][] = [
  [CONDUIT, 20],
  [BARRACKS, 35],
  [BESTIARY, 40],
  ['the-legion/building/citadel', 90],
  [CONDUIT, 150],
];
const TOWER = 'the-legion/building/garrison-tower';

// One Barracks loops Dark Disciples until an expand at 6:00, 6 Legion Labourers bring more Flux than it spends.
const fluxPiles = toLegionLoop([...OPENING, [TOWER, 360]], 6, DISCIPLE);
// One Bestiary loops Mammoths on 2 Legion Labourers: the Flux it lacks keeps it waiting already.
const fluxBound = toLegionLoop([...OPENING, [TOWER, 300]], 2, 'the-legion/unit/mammoth');

const readyCount = (build: Build, entityId: string) =>
  simulateBuild(build, toLegionContext(build)).orders.filter((order) => order.entityId === entityId && order.endAt !== null).length;

describe('Rework and the Flux on the real data (US-010, lot 9)', () => {
  const piles = runOnLegion(fluxPiles, 'rework');
  const bound = runOnLegion(fluxBound, 'rework');

  it('should spend the Flux that piles up on a second Barracks that loops Dark Disciples', () => {
    const copy = piles.timed.find(({ entityId, uid }) => entityId === BARRACKS && uid !== 'b2');

    expect(piles.queued.some(({ entityId, producerUid, repeat }) => entityId === DISCIPLE && producerUid === copy?.uid && repeat)).toBe(true);
    expect(readyCount(piles, DISCIPLE)).toBeGreaterThan(readyCount(fluxPiles, DISCIPLE));
  });

  it('should add no Bestiary when the Flux cannot keep a second one busy', () => {
    expect(bound.timed.filter(({ entityId }) => entityId === BESTIARY)).toHaveLength(1);
  });
});
