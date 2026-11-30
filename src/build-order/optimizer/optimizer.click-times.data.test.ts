import { describe, expect, it } from 'vitest';
import { withOptional } from '../build-editor/build-editor.helpers.ts';
import { toLaneId } from '../engine/engine.state.ts';
import { simulateBuild } from '../engine/engine.ts';
import { toBuild } from '../engine/engine.wiki-fixtures.ts';
import { toTimelineItems } from '../timeline/timeline.helpers.ts';
import { toProducerLanes } from '../timeline/timeline.lanes.ts';
import { runOnLegion, toLegionContext } from './optimizer.data-fixtures.ts';
import { scoreBuild, withCleanClickTimes } from './optimizer.evaluate.ts';
import { toProblem } from './optimizer.problem.ts';
import { toBaseDeadlines, toScore } from './optimizer.score.ts';
import { toWeights } from './optimizer.weights.ts';
import type { Build } from '../build-order.types.ts';

const L = 'the-legion';
const BESTIARY = `${L}/building/bestiary`;
const EXALTED = `${L}/unit/exalted`;
const times = (count: number, value: string) => Array<string>(count).fill(value);

// One Bestiary and 5 Exalted in a queue: Rework adds a second Bestiary (Kieirra 2026-11-30).
const inQueue = toBuild(
  L,
  null,
  [
    [`${L}/building/idal-conduit`, 20],
    [BESTIARY, 40],
    [`${L}/building/citadel`, 120],
  ],
  [...times(6, `${L}/unit/legion-labourer`), ...times(5, EXALTED)],
);

// One Bestiary, 4 Exalted in a queue, then a loop of Exalted.
const queued = toBuild(
  L,
  null,
  [
    [`${L}/building/idal-conduit`, 20],
    [`${L}/building/barracks`, 30],
    [BESTIARY, 40],
    [`${L}/building/citadel`, 90],
  ],
  [...times(6, `${L}/unit/legion-labourer`), ...times(4, `${L}/unit/thrall`), ...times(4, EXALTED)],
);
const inLoop: Build = { ...queued, queued: [...queued.queued, { uid: 'u15', entityId: EXALTED, repeat: true }] };

// What the click times may never change: when each entity starts and ends its orders, and the score.
const toSimulation = (build: Build, original: Build) => {
  const context = toLegionContext(original);
  const before = simulateBuild(original, context);
  const result = simulateBuild(build, context);
  const score = toScore({ ...result, isValid: true }, before.endTime, toWeights(context), toBaseDeadlines(before, context.catalog));
  return { score, orders: result.orders.map(({ entityId, startAt, endAt }) => `${entityId} ${startAt}-${endAt}`).toSorted() };
};

const withUnitAt = (build: Build, uid: string, at: number | undefined): Build => ({
  ...build,
  queued: build.queued.map((step) => (step.uid === uid ? withOptional(step, 'at', at) : step)),
});

// Searched when the module loads: the search stays out of the 5 s of `it`.
const CASES = [
  { name: 'Exalted in a queue', original: inQueue, reworked: runOnLegion(inQueue, 'rework') },
  { name: 'Exalted in a queue and in a loop', original: inLoop, reworked: runOnLegion(inLoop, 'rework') },
];

describe('Click times after a Rework on the real data (Kieirra 2026-11-30)', () => {
  it.each(CASES)('should give no loop a click time when Rework ends with $name', ({ reworked }) => {
    expect(reworked.queued.filter(({ repeat, at }) => repeat && at !== undefined)).toEqual([]);
  });

  it.each(CASES)('should keep a unit click time only for a real delay with $name', ({ original, reworked }) => {
    const simulation = toSimulation(reworked, original);
    const timedUnits = reworked.queued.filter(({ at }) => at !== undefined);

    for (const { uid } of timedUnits) {
      expect(toSimulation(withUnitAt(reworked, uid, undefined), original)).not.toEqual(simulation);
    }
  });

  it.each(CASES)('should draw each Bestiary lane on a single row of the timeline with $name', ({ original, reworked }) => {
    const context = toLegionContext(original);
    const result = simulateBuild(reworked, context);
    const items = toTimelineItems(result, context.catalog, reworked);
    const lanes = toProducerLanes(items, result.lanes, { totalSeconds: 600, pixelsPerSecond: 4 });
    const bestiaryLanes = new Set(reworked.timed.filter(({ entityId }) => entityId === BESTIARY).map(toLaneId));

    expect(lanes.filter(({ id }) => bestiaryLanes.has(id)).map(({ rowCount }) => rowCount)).toEqual(
      [...bestiaryLanes].map(() => 1),
    );
  });

  it('should give exactly the simulation and the score of the best build when its click times are cleaned', () => {
    const exalted = new Set(inQueue.queued.filter(({ entityId }) => entityId === EXALTED).map(({ uid }) => uid));
    const best: Build = { ...inQueue, queued: inQueue.queued.map((step) => (exalted.has(step.uid) ? { ...step, at: 50 } : step)) };
    const problem = toProblem(best, toLegionContext(best), 'rework');
    const fitness = scoreBuild(best, problem);

    const cleaned = withCleanClickTimes({ build: best, ...fitness }, problem);

    expect(toSimulation(cleaned.build, best)).toEqual(toSimulation(best, best));
    expect(scoreBuild(cleaned.build, problem)).toEqual(fitness);
    expect(cleaned.build).not.toEqual(best);
  });
});
