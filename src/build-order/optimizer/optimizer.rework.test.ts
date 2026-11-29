import { describe, expect, it } from 'vitest';
import { toCatalogMap } from '../build-order.helpers.ts';
import {
  BARRACKS,
  BASE,
  ENTITIES,
  HARVESTER,
  LAB,
  SENTINEL,
  WORKER,
  build,
  context,
  entity,
  known,
  values,
} from '../engine/engine.fixtures.ts';
import { toMovedUids, toOutcomeMessage } from './hooks/use-optimizer.helpers.ts';
import { toCandidateBuild } from './optimizer.genome.ts';
import { mutate } from './optimizer.operators.ts';
import { toProblem } from './optimizer.problem.ts';
import { createRandom } from './optimizer.random.ts';
import { toRemovableUids } from './optimizer.removable.ts';
import { repair } from './optimizer.repair.ts';
import { TALENT } from './optimizer.test-fixtures.ts';
import type { Build, QueuedStep } from '../build-order.types.ts';
import type { Gene } from './optimizer.types.ts';

const ENTITIES_WITH_TALENT = [...ENTITIES, TALENT];
const CATALOG = toCatalogMap(ENTITIES_WITH_TALENT);
const toContext = (entities = ENTITIES_WITH_TALENT) =>
  context({
    entities,
    values: values({ startingHexite: known(1000), startingFlux: known(1000) }),
  });

// Two Barracks (s1, s8), a Lab, a talent, two bases (s9, s10), a worker, a harvester and two Sentinels.
const toDuplicates = (sentinel: QueuedStep = { uid: 's6', entityId: SENTINEL.id }): Build =>
  build(
    [
      { uid: 's1', entityId: BARRACKS.id, at: 0 },
      { uid: 's2', entityId: LAB.id, at: 10 },
      { uid: 's3', entityId: TALENT.id, at: 30 },
      { uid: 's8', entityId: BARRACKS.id, at: 20 },
      { uid: 's9', entityId: BASE.id, at: 40 },
      { uid: 's10', entityId: BASE.id, at: 50 },
    ],
    [
      { uid: 's4', entityId: WORKER.id },
      { uid: 's5', entityId: HARVESTER.id },
      sentinel,
      { uid: 's7', entityId: SENTINEL.id },
    ],
  );
const DUPLICATES = toDuplicates();
const problem = toProblem(DUPLICATES, toContext(), 'rework');
const free = (uid: string, isRemoved?: true): Gene =>
  isRemoved ? { kind: 'free', uid, isRemoved } : { kind: 'free', uid };
const removedUidsOf = (genome: Gene[]) =>
  genome.flatMap((gene) => (gene.kind === 'free' && gene.isRemoved ? [gene.uid] : []));

describe('Genome of Rework (US-010, lot 6)', () => {
  it('should free every step but the talent, kept apart, with no anchor', () => {
    expect(problem.genome.every(({ kind }) => kind === 'free')).toBe(true);
    expect(problem.genome).toHaveLength(9);
    expect(problem.anchorUids).toEqual([]);
    expect(problem.frozen.timed.map(({ uid }) => uid)).toEqual(['s3']);
  });

  it('should leave a removed step out of the candidate build', () => {
    const genome = problem.genome.map((gene) => (gene.kind === 'free' && gene.uid === 's8' ? free('s8', true) : gene));

    expect(toCandidateBuild(genome, problem).build.timed.map(({ uid }) => uid)).not.toContain('s8');
  });
});

describe('Steps Rework may remove (US-010, lot 6)', () => {
  it('should allow every copy of a duplicate producer building, never a base nor a single building', () => {
    expect([...toRemovableUids(DUPLICATES, CATALOG)]).toEqual(['s1', 's8']);
  });

  it('should keep a building a step is pinned on', () => {
    expect([
      ...toRemovableUids(toDuplicates({ uid: 's6', entityId: SENTINEL.id, producerUid: 's1' }), CATALOG),
    ]).toEqual(['s8']);
  });

  it('should keep every copy of a building a transformation of the build applies to', () => {
    const transformation = entity('upgrade/drill-barracks', {
      kind: 'upgrade',
      category: 'transformation',
      appliesTo: [BARRACKS.id],
      transformsInto: LAB.id,
    });
    const transformed = {
      ...DUPLICATES,
      timed: [...DUPLICATES.timed, { uid: 's11', entityId: transformation.id, at: 60 }],
    };

    expect(toRemovableUids(transformed, toCatalogMap([...ENTITIES_WITH_TALENT, transformation])).size).toBe(0);
  });

  it('should remove nothing with Optimize', () => {
    expect(toProblem(DUPLICATES, toContext()).removableUids.size).toBe(0);
  });
});

describe('Mutations and repair of Rework (US-010, lot 6)', () => {
  it('should never remove the last Barracks nor a base, nor drop a step of the original build', () => {
    const random = createRandom(7);
    let genome = problem.genome;
    let hasRemoved = false;
    for (let count = 0; count < 300; count += 1) {
      genome = repair(mutate(genome, problem, random), problem);
      const removed = removedUidsOf(genome);
      hasRemoved ||= removed.length > 0;

      expect(removed.length).toBeLessThanOrEqual(1);
      expect(removed.every((uid) => uid === 's1' || uid === 's8')).toBe(true);
      expect(genome.filter((gene) => gene.kind !== 'added')).toHaveLength(problem.genome.length);
    }
    expect(hasRemoved).toBe(true);
  });

  it('should bring the first Barracks back when a crossover removed both', () => {
    const genome = problem.genome.map((gene) =>
      gene.kind === 'free' && ['s1', 's8'].includes(gene.uid) ? free(gene.uid, true) : gene,
    );
    const repaired = repair(genome, problem);
    const first = problem.genome.findIndex((gene) => gene.kind === 'free' && ['s1', 's8'].includes(gene.uid));

    expect(removedUidsOf(repaired)).toHaveLength(1);
    expect(removedUidsOf(repaired)).not.toContain(
      problem.genome[first].kind === 'free' ? problem.genome[first].uid : '',
    );
  });

  it('should place each step after what it needs: a Sentinel after the Barracks kept', () => {
    const sentinelFirst = [
      free('s7'),
      free('s1', true),
      free('s4'),
      free('s2'),
      free('s8'),
      free('s9'),
      free('s10'),
      free('s5'),
      free('s6'),
    ];

    const repaired = repair(sentinelFirst, problem);
    const indexOf = (uid: string) => repaired.findIndex((gene) => gene.kind === 'free' && gene.uid === uid);

    expect(indexOf('s7')).toBeGreaterThan(indexOf('s8'));
    expect(indexOf('s6')).toBeGreaterThan(indexOf('s8'));
  });

  it('should drop an added unit pinned on a removed Barracks', () => {
    const pinned: Gene = {
      kind: 'added',
      entityId: SENTINEL.id,
      producerUid: 's8',
    };
    const genome = [
      ...problem.genome.map((gene) => (gene.kind === 'free' && gene.uid === 's8' ? free('s8', true) : gene)),
      pinned,
    ];

    expect(repair(genome, problem)).not.toContainEqual(pinned);
  });
});

describe('Outcome of Rework (US-010, lot 6)', () => {
  const opening = build(
    [
      { uid: 's1', entityId: BARRACKS.id, at: 0 },
      { uid: 's2', entityId: LAB.id, at: 10 },
    ],
    [
      { uid: 's3', entityId: HARVESTER.id },
      { uid: 's4', entityId: HARVESTER.id },
    ],
  );
  const stepsAt = (starts: Record<string, number>) => ({
    steps: Object.entries(starts).map(([stepUid, startAt]) => ({
      stepUid,
      startAt,
    })),
  });

  it('should count the fewest steps moved, two harvesters swapped moving nothing', () => {
    const before = stepsAt({ s1: 0, s2: 10, s3: 20, s4: 30 });

    expect(toMovedUids(opening, before, stepsAt({ s1: 0, s2: 10, s3: 30, s4: 20 }), CATALOG)).toEqual([]);
    expect(toMovedUids(opening, before, stepsAt({ s1: 15, s2: 0, s3: 20, s4: 30 }), CATALOG)).toHaveLength(1);
  });

  it('should tell the Done before and after, the steps moved and removed, a segment at 0 left out, the failure', () => {
    const gain = {
      kind: 'gain' as const,
      mode: 'rework' as const,
      doneBefore: 402,
      doneAfter: 380,
      isSupplyChecked: true,
    };

    expect(
      toOutcomeMessage(
        {
          ...gain,
          reworked: { movedUids: ['s1', 's2', 's3'], removedCount: 1 },
        },
        CATALOG,
      ),
    ).toBe('Done 6:42 → 6:20 · -0:22 · 3 moved · 1 removed');
    expect(toOutcomeMessage({ ...gain, reworked: { movedUids: ['s1'], removedCount: 0 } }, CATALOG)).toBe(
      'Done 6:42 → 6:20 · -0:22 · 1 moved',
    );
    expect(
      toOutcomeMessage(
        {
          ...gain,
          doneAfter: 402,
          reworked: { movedUids: [], removedCount: 1 },
        },
        CATALOG,
      ),
    ).toBe('Done 6:42 · 1 removed');
    expect(
      toOutcomeMessage(
        {
          kind: 'no-gain',
          mode: 'rework',
          doneBefore: 402,
          isSupplyChecked: true,
        },
        CATALOG,
      ),
    ).toBe('Done 6:42 · no gain');
    expect(
      toOutcomeMessage(
        {
          kind: 'failed',
          mode: 'rework',
          doneBefore: 402,
          isSupplyChecked: true,
        },
        CATALOG,
      ),
    ).toBe('Rework failed. Build unchanged.');
  });
});
