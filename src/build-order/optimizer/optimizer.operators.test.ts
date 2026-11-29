import { describe, expect, it } from 'vitest';
import { DRONE, HARVESTER, SENTINEL } from '../engine/engine.fixtures.ts';
import { addUnit, crossover, mutate } from './optimizer.operators.ts';
import { createRandom } from './optimizer.random.ts';
import { toTestProblem } from './optimizer.test-fixtures.ts';
import type { Gene } from './optimizer.types.ts';

const anchor = (uid: string): Gene => ({ kind: 'anchor', uid });
const uidsOf = (genome: Gene[], kind: Gene['kind']) => genome.flatMap((gene) => (gene.kind === kind && gene.kind !== 'added' ? [gene.uid] : []));
const problem = toTestProblem();

describe('Mutations and crossover (US-010)', () => {
  it('should never remove a step of the original build nor move an anchor', () => {
    const random = createRandom(7);
    let genome = problem.genome;
    for (let count = 0; count < 300; count += 1) {
      genome = mutate(genome, problem, random);

      expect(uidsOf(genome, 'anchor')).toEqual(problem.anchorUids);
      expect(uidsOf(genome, 'free')).toEqual(['s5']);
    }
  });

  it('should add a unit pinned on a producer of the build: the one it makes, else one it can make', () => {
    const random = createRandom(3);
    const added = Array.from({ length: 30 }, () => addUnit(problem.genome, problem, random).find((gene) => gene.kind === 'added'));

    expect(new Set(added.map((gene) => (gene?.kind === 'added' ? `${gene.producerUid} ${gene.entityId}` : '')))).toEqual(
      new Set([`s1 ${SENTINEL.id}`, `s2 ${DRONE.id}`]),
    );
  });

  it('should keep the anchors of the parents, place each free gene as in one parent and the added steps as in the first', () => {
    const added: Gene = { kind: 'added', entityId: HARVESTER.id };
    const harvester: Gene = { kind: 'free', uid: 's5' };
    const first = [anchor('s1'), added, anchor('s4'), anchor('s2'), harvester, anchor('s6'), anchor('s7')];
    const second = [harvester, ...['s1', 's4', 's2', 's6', 's7'].map(anchor)];
    const random = createRandom(11);

    const children = Array.from({ length: 50 }, () => crossover(first, second, random));

    expect(new Set(children.map((child) => child.indexOf(harvester)))).toEqual(new Set([0, 4]));
    for (const child of children) {
      expect(uidsOf(child, 'anchor')).toEqual(['s1', 's4', 's2', 's6', 's7']);
      expect(child[child.indexOf(added) - 1]).toEqual(anchor('s1'));
    }
  });
});
