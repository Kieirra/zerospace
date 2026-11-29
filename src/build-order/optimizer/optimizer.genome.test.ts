import { describe, expect, it } from 'vitest';
import { HARVESTER } from '../engine/engine.fixtures.ts';
import { toCandidateBuild, toExportedBuild, toGenomeKey } from './optimizer.genome.ts';
import { OPENING, toTestProblem } from './optimizer.test-fixtures.ts';
import type { Gene } from './optimizer.types.ts';

const anchor = (uid: string): Gene => ({ kind: 'anchor', uid });
const problem = toTestProblem();

describe('Genome of a build (US-010)', () => {
  it('should order the steps that move by their start, the harvester free, the talent apart', () => {
    expect(problem.genome).toEqual([anchor('s1'), anchor('s4'), anchor('s2'), { kind: 'free', uid: 's5' }, anchor('s6'), anchor('s7')]);
    expect(problem.anchorUids).toEqual(['s1', 's4', 's2', 's6', 's7']);
    expect(problem.frozen).toEqual({ timed: [OPENING.timed[2]], queued: [] });
  });

  it('should decode every timed step at 0 and every unit without time, in gene order, an added step with a new uid', () => {
    const genome: Gene[] = [...problem.genome.slice(0, 5), { kind: 'added', entityId: HARVESTER.id }, anchor('s7')];

    const { build, chainUids } = toCandidateBuild(genome, problem);

    expect(chainUids).toEqual(['s1', 's4', 's2', 's5', 's6', 's8', 's7']);
    expect(build.timed.map(({ uid, at }) => [uid, at])).toEqual([['s3', 30], ['s1', 0], ['s2', 0]]);
    expect(build.queued).toEqual([
      { uid: 's4', entityId: OPENING.queued[0].entityId },
      { uid: 's5', entityId: OPENING.queued[1].entityId },
      { uid: 's6', entityId: OPENING.queued[2].entityId, producerUid: 's1' },
      { uid: 's8', entityId: HARVESTER.id },
      { uid: 's7', entityId: OPENING.queued[3].entityId },
    ]);
  });

  it('should click each step of the chain at the whole second after its chained click, timed steps in canonical order', () => {
    const candidate = toCandidateBuild(problem.genome, problem);
    const clicks: Record<string, number> = { s1: 0, s2: 20.3, s4: 0, s5: 18, s6: 30, s7: 66.1 };
    const run = { orders: Object.entries(clicks).map(([stepUid, clickAt]) => ({ stepUid, entityId: '', occurrence: 0, clickAt, startAt: null, endAt: null })) };

    const exported = toExportedBuild(candidate, run);

    expect(exported.timed.map(({ uid, at }) => [uid, at])).toEqual([['s1', 0], ['s2', 21], ['s3', 30]]);
    expect(exported.queued.map(({ uid, at }) => [uid, at])).toEqual([['s4', 0], ['s5', 18], ['s6', 30], ['s7', 67]]);
  });

  it('should give two genomes the same key only when they give the same build', () => {
    const added: Gene = { kind: 'added', entityId: HARVESTER.id };

    expect(toGenomeKey([anchor('s1'), added])).toBe(toGenomeKey([anchor('s1'), { ...added }]));
    expect(toGenomeKey([anchor('s1'), added])).not.toBe(toGenomeKey([added, anchor('s1')]));
  });
});
