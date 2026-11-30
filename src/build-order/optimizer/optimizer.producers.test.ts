import { describe, expect, it } from 'vitest';
import { BARRACKS, BASE, ENTITIES, LAB, SENTINEL, SUPPLY_PLATFORM, WORKER, build, context, entity, known, values } from '../engine/engine.fixtures.ts';
import { simulateBuild } from '../engine/engine.ts';
import { toBuild, toRealContext } from '../engine/engine.wiki-fixtures.ts';
import { toBeforeAfter } from './before-after/before-after.helpers.ts';
import { toAddedUids } from './hooks/use-optimizer.helpers.ts';
import { MAX_ADDED_PRODUCERS } from './optimizer.constants.ts';
import { scoreBuild, withoutUselessSupply } from './optimizer.evaluate.ts';
import { isAddedProducer, toCandidateBuild } from './optimizer.genome.ts';
import { addProducer, removeProducer } from './optimizer.operators.ts';
import { toProblem } from './optimizer.problem.ts';
import { toProducerCopies } from './optimizer.producers.ts';
import { createRandom } from './optimizer.random.ts';
import { repair } from './optimizer.repair.ts';
import type { Build, QueuedStep } from '../build-order.types.ts';
import type { AddedGene, Gene } from './optimizer.types.ts';

// A factory the Lab unlocks, and its tank.
const FACTORY = entity('building/factory', { kind: 'building', category: 'building', duration: 20, requires: [LAB.id] });
const TANK = entity('unit/tank', { duration: 20, producedBy: [FACTORY.id] });
const ALL = [...ENTITIES, FACTORY, TANK];
const testContext = (supply?: number) =>
  context({
    entities: ALL,
    values: values({
      startingHexite: known(5000),
      startingFlux: known(5000),
      ...(supply === undefined ? {} : { startingSupply: known(supply), supplyCap: known(200) }),
    }),
  });

// Two Barracks and three Sentinels on them, a Lab, a supply building, a worker on the base, and the queued steps given.
const toTwoBarracks = (queued: QueuedStep[] = []): Build =>
  build(
    [
      { uid: 'b1', entityId: BARRACKS.id, at: 0 },
      { uid: 'b2', entityId: BARRACKS.id, at: 0 },
      { uid: 'b3', entityId: LAB.id, at: 0 },
      { uid: 'b4', entityId: SUPPLY_PLATFORM.id, at: 0 },
    ],
    [
      { uid: 'u1', entityId: WORKER.id },
      { uid: 'u2', entityId: SENTINEL.id },
      { uid: 'u3', entityId: SENTINEL.id },
      { uid: 'u4', entityId: SENTINEL.id },
      ...queued,
    ],
  );

const copiesOf = (opening: Build, simulationContext = testContext()) =>
  toProducerCopies(opening, simulateBuild(opening, simulationContext), simulationContext);

const added = (entityId: string, fields: Partial<AddedGene> = {}): Gene => ({ kind: 'added', entityId, ...fields });
const free = (uid: string): Gene => ({ kind: 'free', uid });

describe('Producer buildings Rework may copy (US-010, lot 9)', () => {
  it('should offer only a type of the build that makes a unit of the build, never the base nor a supply building', () => {
    expect(copiesOf(toTwoBarracks())).toEqual([
      { entityId: BARRACKS.id, units: [{ entityId: SENTINEL.id, isLoop: false, count: 2 }] },
    ]);
  });

  it('should add a loop when the build loops that unit', () => {
    const copies = copiesOf(toTwoBarracks([{ uid: 'u5', entityId: SENTINEL.id, repeat: true }]));

    expect(copies[0].units).toEqual([{ entityId: SENTINEL.id, isLoop: true, count: 2 }]);
  });

  it('should offer the mercenary building with its recruits, and every producer of the build that makes a unit', () => {
    const late = toBuild(
      'the-legion',
      'free-corsairs',
      [
        ['the-legion/building/idal-conduit', 20],
        ['the-legion/building/barracks', 35],
        ['the-legion/building/citadel', 90],
        ['free-corsairs/building/free-corsair-mercenary-outpost', 150],
      ],
      ['the-legion/unit/legion-labourer', 'the-legion/unit/thrall', 'the-legion/unit/thrall', 'free-corsairs/unit/corsair-raider'],
    );

    expect(copiesOf(late, toRealContext(late))).toEqual([
      { entityId: 'the-legion/building/barracks', units: [{ entityId: 'the-legion/unit/thrall', isLoop: false, count: 2 }] },
      {
        entityId: 'free-corsairs/building/free-corsair-mercenary-outpost',
        units: [{ entityId: 'free-corsairs/unit/corsair-raider', isLoop: false, count: 1 }],
      },
    ]);
  });

  it('should copy nothing with Optimize', () => {
    expect(toProblem(toTwoBarracks(), testContext()).additions.producerCopies).toEqual([]);
    expect(toProblem(toTwoBarracks(), testContext(), 'rework').additions.producerCopies).toHaveLength(1);
  });
});

describe('Adding a producer building (US-010, lot 9)', () => {
  const problem = toProblem(toTwoBarracks(), testContext(), 'rework');
  const loopProblem = toProblem(toTwoBarracks([{ uid: 'u5', entityId: SENTINEL.id, repeat: true }]), testContext(), 'rework');

  it('should add a Barracks and the Sentinels of a Barracks of the build after it, pinned on its key', () => {
    const genome = addProducer(problem.genome, problem, createRandom(1));
    const producer = genome.find(isAddedProducer);
    const units = genome.filter((gene) => gene.kind === 'added' && gene.producerUid === producer?.key);

    expect(producer).toMatchObject({ entityId: BARRACKS.id, key: '+1' });
    expect(units).toEqual([added(SENTINEL.id, { producerUid: '+1' }), added(SENTINEL.id, { producerUid: '+1' })]);
    expect(units.every((unit) => genome.indexOf(unit) > genome.indexOf(producer as Gene))).toBe(true);
  });

  it('should add one loop when the build loops the unit', () => {
    const genome = addProducer(loopProblem.genome, loopProblem, createRandom(2));

    expect(genome.filter((gene) => gene.kind === 'added')).toEqual([
      added(BARRACKS.id, { key: '+1' }),
      added(SENTINEL.id, { producerUid: '+1', repeat: true }),
    ]);
  });

  it('should give the next key to a second copy, and remove a copy with its units', () => {
    const twice = addProducer(addProducer(problem.genome, problem, createRandom(3)), problem, createRandom(4));

    expect(twice.filter(isAddedProducer).map(({ key }) => key).toSorted()).toEqual(['+1', '+2']);
    expect(removeProducer(twice, problem, createRandom(5)).filter((gene) => gene.kind === 'added')).toHaveLength(3);
  });

  it('should pin the units on the uid the copy gets, a loop kept', () => {
    const genome = [...loopProblem.genome, added(BARRACKS.id, { key: '+1' }), added(SENTINEL.id, { producerUid: '+1', repeat: true })];

    const { build: candidate } = toCandidateBuild(genome, loopProblem);
    const copy = candidate.timed.find(({ uid }) => !['b1', 'b2', 'b3', 'b4'].includes(uid));

    expect(copy?.entityId).toBe(BARRACKS.id);
    expect(candidate.queued.at(-1)).toMatchObject({ entityId: SENTINEL.id, producerUid: copy?.uid, repeat: true });
  });
});

describe('Repair of an added producer building (US-010, lot 9)', () => {
  const opening = build(
    [{ uid: 'b1', entityId: LAB.id, at: 0 }, { uid: 'b2', entityId: FACTORY.id, at: 0 }],
    [{ uid: 'u1', entityId: TANK.id }],
  );
  const problem = toProblem(opening, testContext(), 'rework');

  it('should place the copy after its requirements and its units after it', () => {
    const genome = [added(TANK.id, { producerUid: '+1' }), added(FACTORY.id, { key: '+1' }), free('b1'), free('b2'), free('u1')];

    const repaired = repair(genome, problem);

    expect(repaired.indexOf(genome[1])).toBeGreaterThan(repaired.indexOf(genome[2]));
    expect(repaired.indexOf(genome[0])).toBeGreaterThan(repaired.indexOf(genome[1]));
  });

  it('should remove a copy without a unit, and the units of a copy gone', () => {
    const genome = [...problem.genome, added(FACTORY.id, { key: '+1' }), added(TANK.id, { producerUid: '+2' })];

    expect(repair(genome, problem).filter((gene) => gene.kind === 'added')).toEqual([]);
  });

  it(`should keep ${MAX_ADDED_PRODUCERS} copies at most, and the added steps under their cap`, () => {
    const copies = [1, 2, 3, 4].flatMap((index) => [added(FACTORY.id, { key: `+${index}` }), added(TANK.id, { producerUid: `+${index}` })]);
    const capped = { ...problem, additions: { ...problem.additions, maxCount: 4 } };

    expect(repair([...problem.genome, ...copies], problem).filter(isAddedProducer)).toHaveLength(MAX_ADDED_PRODUCERS);
    expect(repair([...problem.genome, ...copies], capped).filter((gene) => gene.kind === 'added')).toHaveLength(4);
  });
});

describe('Added supply buildings Rework keeps (US-010, lot 9)', () => {
  // 3 supply at the start, two Sentinels of 3 supply on a Barracks: the second one waits for a supply building.
  const DEPOT = entity('building/depot', { kind: 'building', category: 'building', duration: 30, supplyProvided: 12 });
  const supplyContext = context({
    entities: [...ALL, DEPOT],
    values: values({ startingHexite: known(5000), startingFlux: known(5000), startingSupply: known(3), supplyCap: known(200) }),
  });
  const toOriginal = (supplyId: string): Build =>
    build(
      [{ uid: 'b1', entityId: BARRACKS.id, at: 0 }, { uid: 'b3', entityId: supplyId, at: 100 }],
      [{ uid: 'u1', entityId: SENTINEL.id }, { uid: 'u2', entityId: SENTINEL.id }],
    );
  // The original build and a Supply Platform added at 0:00.
  const toPruned = (original: Build, simulationContext = supplyContext) => {
    const problem = toProblem(original, simulationContext, 'rework');
    const withSupply: Build = { ...original, timed: [...original.timed, { uid: 'b2', entityId: SUPPLY_PLATFORM.id, at: 0 }] };
    return withoutUselessSupply({ build: withSupply, ...scoreBuild(withSupply, problem) }, problem).build.timed;
  };

  it('should remove an added supply building the cap never needs', () => {
    expect(toPruned(toOriginal(DEPOT.id), testContext()).map(({ uid }) => uid)).toEqual(['b1', 'b3']);
  });

  it('should keep it when the second Sentinel waits for the cap without it', () => {
    expect(toPruned(toOriginal(DEPOT.id)).map(({ uid }) => uid)).toEqual(['b1', 'b3', 'b2']);
  });

  it('should remove it when the supply building of the build it replaced takes its time', () => {
    expect(toPruned(toOriginal(SUPPLY_PLATFORM.id))).toEqual([
      { uid: 'b1', entityId: BARRACKS.id, at: 0 },
      { uid: 'b3', entityId: SUPPLY_PLATFORM.id, at: 0 },
    ]);
  });
});

describe('Before / After with a producer building added (US-010, lot 9)', () => {
  const run = (endTime: number, orders: [string, number][]) => ({ endTime, orders: orders.map(([entityId, endAt]) => ({ entityId, endAt })) });
  const rework = { mode: 'rework' as const, reworked: { movedUids: [], removedCount: 0 } };

  it('should show the copies of a production building after Done, more in green, fewer in orange', () => {
    const one = run(300, [[BARRACKS.id, 30], [BASE.id, 60]]);
    const two = run(290, [[BARRACKS.id, 30], [BARRACKS.id, 50], [BASE.id, 60]]);

    expect(toBeforeAfter(rework, 3, { before: one, after: two }, testContext()).rows.slice(0, 2)).toEqual([
      { label: 'Done', before: '5:00', after: '4:50', sense: 'better' },
      { label: 'Barracks', before: '×1', after: '×2', sense: 'better' },
    ]);
    expect(toBeforeAfter(rework, 0, { before: two, after: one }, testContext()).rows[1]).toMatchObject({ before: '×2', after: '×1', sense: 'worse' });
  });

  it('should count the added building in the header with the added steps', () => {
    const optimized: Build = { ...toTwoBarracks(), timed: [...toTwoBarracks().timed, { uid: 's1', entityId: BARRACKS.id, at: 0 }] };

    expect(toAddedUids(toTwoBarracks(), optimized)).toEqual(['s1']);
    expect(toBeforeAfter(rework, 3, { before: run(300, []), after: run(300, []) }, testContext()).counts).toBe('3 added');
  });
});
