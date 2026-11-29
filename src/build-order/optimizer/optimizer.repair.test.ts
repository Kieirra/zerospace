import { describe, expect, it } from 'vitest';
import { BARRACKS, BASE, ENTITIES, HARVESTER, LAB, SENTINEL, SUPPLY_PLATFORM, build, context, entity, known, values } from '../engine/engine.fixtures.ts';
import { toProblem } from './optimizer.problem.ts';
import { repair } from './optimizer.repair.ts';
import { OPENING, toTestProblem } from './optimizer.test-fixtures.ts';
import type { Gene } from './optimizer.types.ts';

// s5 (a harvester) and s9 (a supply building) are free genes, every other step an anchor.
const original = (uid: string): Gene => ({ kind: ['s5', 's9'].includes(uid) ? 'free' : 'anchor', uid });
const originals = (...uids: string[]) => uids.map(original);
const harvester: Gene = { kind: 'added', entityId: HARVESTER.id };

describe('Repair of a genome (US-010)', () => {
  const problem = toTestProblem();

  it('should move an added unit right after the building it is pinned on', () => {
    const sentinel: Gene = { kind: 'added', entityId: SENTINEL.id, producerUid: 's1' };

    expect(repair([sentinel, ...problem.genome], problem)).toEqual([original('s1'), sentinel, ...originals('s4', 's2', 's5', 's6', 's7')]);
  });

  it('should keep the anchors in their order and move the free supply building an anchor needs right before it', () => {
    const depot = entity('building/depot', { kind: 'building', category: 'building', requires: [SUPPLY_PLATFORM.id] });
    const opening = build(
      [
        { uid: 's9', entityId: SUPPLY_PLATFORM.id, at: 0 },
        { uid: 's1', entityId: depot.id, at: 40 },
        { uid: 's2', entityId: LAB.id, at: 50 },
      ],
      [],
    );
    const supplied = toProblem(opening, context({ entities: [...ENTITIES, depot], values: values({ startingHexite: known(1000) }) }));

    expect(repair(originals('s1', 's2', 's9'), supplied)).toEqual(originals('s9', 's1', 's2'));
  });

  it('should keep a genome whose steps all come after what they need', () => {
    expect(repair(problem.genome, problem)).toEqual(problem.genome);
  });

  it('should drop the added harvesters past the cap: 8, one in the build', () => {
    const repaired = repair([...problem.genome, ...Array<Gene>(9).fill(harvester)], problem);

    expect(repaired.filter((gene) => gene.kind === 'added')).toHaveLength(7);
  });

  it('should move an added recruit right after the first building of its tier, one of a group (US-010)', () => {
    const recruit = entity('unit/recruit', { producedBy: [BASE.id], requiresOneOf: [[BARRACKS.id, LAB.id]] });
    const opening = build(
      [
        { uid: 's1', entityId: BARRACKS.id, at: 0 },
        { uid: 's2', entityId: LAB.id, at: 10 },
      ],
      [],
    );
    const tiered = toProblem(opening, context({ entities: [...ENTITIES, recruit], values: values({ startingHexite: known(1000) }) }));
    const added: Gene = { kind: 'added', entityId: recruit.id };

    expect(repair([added, ...originals('s1', 's2')], tiered)).toEqual([original('s1'), added, original('s2')]);
  });

  describe('with the supply checked (4 at start, 3 a Sentinel)', () => {
    const supplied = { startingSupply: known(4) };

    it('should add a supply building before the Sentinel that passes the cap', () => {
      const checked = toTestProblem(OPENING, supplied);

      expect(repair(checked.genome, checked)).toEqual([...originals('s1', 's4', 's2', 's5', 's6'), { kind: 'added', entityId: SUPPLY_PLATFORM.id }, original('s7')]);
    });

    it('should move the supply building of the build before that Sentinel, rather than add one', () => {
      const withPlatform = { ...OPENING, timed: [...OPENING.timed, { uid: 's9', entityId: SUPPLY_PLATFORM.id, at: 120 }] };
      const checked = toTestProblem(withPlatform, supplied);

      expect(repair(originals('s1', 's4', 's2', 's5', 's6', 's7', 's9'), checked)).toEqual(originals('s1', 's4', 's2', 's5', 's6', 's9', 's7'));
    });
  });
});
