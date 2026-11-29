import { describe, expect, it } from 'vitest';
import { formatClock } from '../../build-order.helpers.ts';
import { createSimulationContext, simulateBuild } from '../../engine/engine.ts';
import { getCatalogWithMisc, toBuild } from '../../engine/engine.wiki-fixtures.ts';
import { toAddedUids, toOutcome } from '../hooks/use-optimizer.helpers.ts';
import { createIsland, evolve, toBestBuild } from '../optimizer.search.ts';
import { toBeforeAfter } from './before-after.helpers.ts';
import type { SimulationResult } from '../../engine/engine.types.ts';

const times = <T,>(count: number, value: T) => Array<T>(count).fill(value);

// The expand of `optimizer.data.test.ts`.
const expand = toBuild(
  'the-legion',
  null,
  [
    ['the-legion/building/idal-conduit', 20],
    ['the-legion/building/barracks', 35],
    ['the-legion/building/bestiary', 40],
    ['the-legion/building/citadel', 90],
    ['the-legion/building/garrison-tower', 150],
    ['the-legion/upgrade/battle-frenzy', 140],
    ['the-legion/building/idal-conduit', 110],
  ],
  [...times(6, 'the-legion/unit/legion-labourer'), ...times(8, 'the-legion/unit/thrall'), ...times(4, 'the-legion/unit/exalted')],
);
const context = createSimulationContext(expand, getCatalogWithMisc('the-legion'), null);
const GARRISON_TOWER = 'the-legion/building/garrison-tower';

const readyAt = (result: SimulationResult, entityId: string) => result.orders.find((order) => order.entityId === entityId)?.endAt ?? 0;

// Searched once when the module loads, like the other data tests: the search stays out of the 5 s of `it`.
const island = createIsland({ build: expand, context }, 1);
evolve(island, 40);
const outcome = toOutcome(expand, [toBestBuild(island).build], context);
const applied = outcome.build ?? expand;
const before = simulateBuild(expand, context);
const after = simulateBuild(applied, context);

describe('Before / After card on the real data (US-010, lot 7)', () => {
  it('should show the Done and the base of the build applied by Optimize when it brings them earlier', () => {
    const { rows } = toBeforeAfter(outcome, toAddedUids(expand, applied).length, { before, after }, context);

    expect(outcome.kind).toBe('gain');
    expect(rows.slice(0, 2)).toEqual([
      { label: 'Done', before: formatClock(before.endTime), after: formatClock(after.endTime), sense: 'better' },
      {
        label: 'Garrison Tower',
        before: formatClock(readyAt(before, GARRISON_TOWER)),
        after: formatClock(readyAt(after, GARRISON_TOWER)),
        sense: 'better',
      },
    ]);
  });
});
