import { describe, expect, it } from 'vitest';
import { REFUSED, compareFitness, toFitness, toScore, toTargetEnds } from './optimizer.score.ts';

const WEIGHTS = new Map([['thrall', 30]]);
const NO_BASE = new Map<string, number[]>();

const order = (stepUid: string, endAt: number | null, occurrence = 0) => ({ stepUid, occurrence, entityId: 'thrall', endAt });
const run = (orders: ReturnType<typeof order>[]) => ({ isValid: true, endTime: 100, orders });
const fitnessOf = (orders: ReturnType<typeof order>[], targetUids = ['s1', 's2']) => toFitness(run(orders), 100, WEIGHTS, NO_BASE, targetUids);

describe('Fitness with steps prioritized with ★ (US-010, lot 8)', () => {
  it('should read the ready time of each ★ in their order, copies and steps without order aside', () => {
    const orders = [order('s1', 40), order('s2', 70), order('s2', 95, 1), order('s3', 99)];

    expect(toTargetEnds(run(orders), ['s2', 'talent', 's1'])).toEqual([70, 40]);
    expect(toTargetEnds(run(orders), [])).toEqual([]);
  });

  it('should keep the score apart, as without ★', () => {
    const orders = [order('s1', 40), order('s2', 70)];

    expect(fitnessOf(orders)).toEqual({ score: toScore(run(orders), 100, WEIGHTS, NO_BASE), targetEnds: [40, 70] });
    expect(toFitness(run(orders), 100, WEIGHTS, NO_BASE)).toEqual({ score: 30 * 60 + 30 * 30, targetEnds: [] });
  });

  it('should rank on the ★ n°1 first, then the n°2, then the score', () => {
    const better = { score: 0, targetEnds: [40, 90] };

    expect(compareFitness(better, { score: 1e9, targetEnds: [41, 10] })).toBeGreaterThan(0);
    expect(compareFitness(better, { score: 1e9, targetEnds: [40, 90.1] })).toBeGreaterThan(0);
    expect(compareFitness({ score: 2, targetEnds: [40, 90] }, better)).toBeGreaterThan(0);
    expect(compareFitness(better, { ...better })).toBe(0);
  });

  it('should stay exact with many ★, where one number would lose a tenth of a second against the score', () => {
    const ends = Array.from({ length: 12 }, (_, index) => 1700 + index);
    const later = { score: 1e15, targetEnds: [...ends.slice(0, 11), 1711.1] };

    expect(compareFitness({ score: 0, targetEnds: ends }, later)).toBeGreaterThan(0);
  });

  it('should give another best when the ★ swap ranks', () => {
    const first = [order('s1', 40), order('s2', 80)];
    const second = [order('s1', 60), order('s2', 50)];

    expect(compareFitness(fitnessOf(first, ['s1', 's2']), fitnessOf(second, ['s1', 's2']))).toBeGreaterThan(0);
    expect(compareFitness(fitnessOf(first, ['s2', 's1']), fitnessOf(second, ['s2', 's1']))).toBeLessThan(0);
  });

  it('should refuse a run where a ★ is never ready, a copy never ready being fine, a refused run below any other', () => {
    expect(fitnessOf([order('s1', 40), order('s2', null)])).toEqual(REFUSED);
    expect(fitnessOf([order('s1', 40), order('s2', 50), order('s2', null, 1)])).not.toEqual(REFUSED);
    expect(compareFitness(REFUSED, { score: 0, targetEnds: [99] })).toBeLessThan(0);
    expect(compareFitness(REFUSED, REFUSED)).toBe(0);
  });
});
