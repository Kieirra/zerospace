import { describe, expect, it } from 'vitest';
import { FREE_BUILDING, SENTINEL, WORKER, build, building, context, known, rules, unit, values, withBank } from './engine.fixtures.ts';
import { simulateForScore } from './engine.fitness.ts';
import type { FitnessRun } from './engine.fitness.ts';

const orderOf = (run: FitnessRun, uid: string) => {
  const order = run.orders.find(({ stepUid }) => stepUid === uid);
  if (!order) throw new Error(`No order ${uid}`);
  return order;
};

describe('Simulation for the score (US-010)', () => {
  // No reservation: the free building starts at 0 unless the chain holds it behind the worker (60 Hexite at 6 / s).
  const noReservation = context({ rules: rules('none'), values: values({ startingHexite: known(0) }) });
  const worker = unit(WORKER.id);
  const free = building(FREE_BUILDING.id, 0);
  const opening = build([free], [worker]);

  it('should release an order of the chain only once the previous one has started', () => {
    const unchained = orderOf(simulateForScore(opening, noReservation, { cutoffSeconds: 600 }), free.uid);
    const chained = simulateForScore(opening, noReservation, { chainUids: [worker.uid, free.uid], cutoffSeconds: 600 });

    expect(unchained.clickAt).toBe(0);
    expect(orderOf(chained, worker.uid).endAt).toBe(28);
    expect(orderOf(chained, free.uid)).toMatchObject({ clickAt: 10, endAt: 15 });
    expect(chained.endTime).toBe(28);
  });

  it('should reject a build with a step in error without simulating it', () => {
    const run = simulateForScore(build([], [unit(SENTINEL.id)]), withBank(1000), { cutoffSeconds: 600 });

    expect(run).toMatchObject({ isValid: false, orders: [] });
  });

  it('should stop at the cutoff, an order never started making the run invalid', () => {
    const run = simulateForScore(build([], [unit(WORKER.id), unit(WORKER.id)]), withBank(60), { cutoffSeconds: 5 });

    expect(run.isValid).toBe(false);
    expect(run.endTime).toBe(18);
    expect(run.orders.map(({ endAt }) => endAt)).toEqual([18, null]);
  });
});
