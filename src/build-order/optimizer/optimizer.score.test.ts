import { describe, expect, it } from 'vitest';
import { BASE, ENTITIES, context } from '../engine/engine.fixtures.ts';
import { isFrozenStartKept, toAnchorInversion, toBaseDeadlines, toFrozenStarts, toScore } from './optimizer.score.ts';

const WEIGHTS = new Map([
  ['thrall', 30],
  ['barracks', 0],
]);

const NO_BASE = new Map<string, number[]>();

const run = (orders: { entityId: string; endAt: number | null }[], endTime = 100, isValid = true) => ({ isValid, endTime, orders });

describe('Score of a run (US-010)', () => {
  it('should add weight × seconds left before the horizon of every order, copies included', () => {
    const score = toScore(run([{ entityId: 'thrall', endAt: 60 }, { entityId: 'thrall', endAt: 90 }, { entityId: 'barracks', endAt: 30 }]), 100, WEIGHTS, NO_BASE);

    expect(score).toBe(30 * 40 + 30 * 10);
  });

  it('should score a unit ready earlier higher', () => {
    expect(toScore(run([{ entityId: 'thrall', endAt: 50 }]), 100, WEIGHTS, NO_BASE)).toBeGreaterThan(toScore(run([{ entityId: 'thrall', endAt: 60 }]), 100, WEIGHTS, NO_BASE));
  });

  it('should refuse a run in error, or done after the horizon', () => {
    expect(toScore(run([], 100, false), 100, WEIGHTS, NO_BASE)).toBe(-Infinity);
    expect(toScore(run([{ entityId: 'thrall', endAt: 101 }], 101), 100, WEIGHTS, NO_BASE)).toBe(-Infinity);
  });

  it('should count an unknown entity or an order never ended as nothing', () => {
    expect(toScore(run([{ entityId: 'ghost', endAt: 10 }, { entityId: 'thrall', endAt: null }]), 100, WEIGHTS, NO_BASE)).toBe(0);
  });

  it('should refuse a run where a base of the original build is ready later, the n-th copy against the n-th time', () => {
    const { catalog } = context({ entities: ENTITIES });
    const deadlines = toBaseDeadlines(run([{ entityId: BASE.id, endAt: 80 }, { entityId: BASE.id, endAt: 40 }]), catalog);
    const scoreOf = (first: number, second: number) =>
      toScore(run([{ entityId: BASE.id, endAt: first }, { entityId: BASE.id, endAt: second }]), 100, WEIGHTS, deadlines);

    expect(deadlines.get(BASE.id)).toEqual([40, 80]);
    expect(scoreOf(80, 40)).toBe(0);
    expect(scoreOf(30, 70)).toBe(0);
    expect(scoreOf(41, 80)).toBe(-Infinity);
    expect(scoreOf(40, 81)).toBe(-Infinity);
    expect(toScore(run([{ entityId: BASE.id, endAt: 40 }, { entityId: BASE.id, endAt: null }]), 100, WEIGHTS, deadlines)).toBe(-Infinity);
  });

  it('should find the first anchor started before the one ahead of it, two anchors at once being in order', () => {
    const orders = (starts: Record<string, number>) =>
      Object.entries(starts).map(([stepUid, startAt]) => ({ stepUid, occurrence: 0, startAt }));

    expect(toAnchorInversion(orders({ a: 0, b: 10, c: 10 }), ['a', 'b', 'c'])).toBeUndefined();
    expect(toAnchorInversion(orders({ a: 0, b: 20, c: 15 }), ['a', 'b', 'c'])).toEqual({ uid: 'c', notBefore: 20 });
  });

  it('should refuse a frozen step started later than in the original build, whatever the start of the other steps', () => {
    const original = [
      { stepUid: 'copy', occurrence: 0, startAt: 200 },
      { stepUid: 'echo', occurrence: 0, startAt: 172 },
    ];
    const starts = toFrozenStarts({ orders: original }, { timed: [], queued: [{ uid: 'copy', entityId: 'echo', producerUid: 'replicate', at: 200 }] });
    const keeps = (copyStart: number | null) => isFrozenStartKept([{ stepUid: 'copy', occurrence: 0, startAt: copyStart }, { stepUid: 'echo', occurrence: 0, startAt: 250 }], starts);

    expect(starts).toEqual(new Map([['copy', 200]]));
    expect(keeps(200)).toBe(true);
    expect(keeps(190)).toBe(true);
    expect(keeps(245.8)).toBe(false);
    expect(keeps(null)).toBe(false);
  });
});
