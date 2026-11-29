import { describe, expect, it } from 'vitest';
import { toCatalogMap } from '../../build-order.helpers.ts';
import { ENTITIES, HARVESTER, SUPPLY_PLATFORM, WORKER } from '../../engine/engine.fixtures.ts';
import { OPENING, toTestProblem } from '../optimizer.test-fixtures.ts';
import { toAddedUids, toOutcome, toOutcomeMessage, toPercent, toWorkerCount } from './use-optimizer.helpers.ts';

const { context } = toTestProblem();
const CATALOG = toCatalogMap(ENTITIES);

// The second Sentinel waits for 1:20 when the Barracks is free at 1:06.
const late = { ...OPENING, queued: OPENING.queued.map((step) => (step.uid === 's7' ? { ...step, at: 80 } : step)) };
const better = { ...OPENING, queued: [...OPENING.queued.map((step) => (step.uid === 's7' ? { ...step, at: 66 } : step)), { uid: 's8', entityId: WORKER.id }] };

describe('Optimize hook helpers (US-010)', () => {
  it('should leave one core to the page and use 4 workers at most', () => {
    expect([undefined, 1, 2, 4, 8, 16].map(toWorkerCount)).toEqual([1, 1, 1, 3, 4, 4]);
  });

  it('should show the furthest of the time and the generations without gain, 99 % at most', () => {
    expect(toPercent({ elapsedMs: 1500, noGain: 3 })).toBe(25);
    expect(toPercent({ elapsedMs: 3000, noGain: 6 })).toBe(50);
    expect(toPercent({ elapsedMs: 30000, noGain: 0 })).toBe(99);
  });

  it('should apply a build that scores higher, with its new Done, the steps ready earlier and the steps added', () => {
    const outcome = toOutcome(late, [OPENING, better], context);

    expect(outcome).toMatchObject({ kind: 'gain', build: better, doneBefore: 116, doneAfter: 102, earlierCount: 1, added: [{ entityId: WORKER.id, count: 1 }] });
  });

  it('should keep the original when no build scores higher, or one loses a step of the original', () => {
    expect(toOutcome(OPENING, [OPENING], context).kind).toBe('no-gain');
    expect(toOutcome(late, [{ ...better, queued: better.queued.slice(1) }], context).kind).toBe('no-gain');
  });

  it('should tell the Done before and after, the gain and the steps added', () => {
    const gain = { kind: 'gain' as const, mode: 'optimize' as const, doneBefore: 402, doneAfter: 358, isSupplyChecked: true };
    const added = [{ entityId: HARVESTER.id, count: 2 }, { entityId: SUPPLY_PLATFORM.id, count: 1 }];

    expect(toOutcomeMessage({ ...gain, added }, CATALOG)).toBe('Done 6:42 → 5:58 · -0:44 · +2 Harvester · +1 Supply Platform');
    expect(toOutcomeMessage({ ...gain, doneAfter: 402, earlierCount: 14 }, CATALOG)).toBe('Done 6:42 · 0:00 · 14 steps earlier');
    expect(toOutcomeMessage({ ...gain, isSupplyChecked: false }, CATALOG)).toBe('Done 6:42 → 5:58 · -0:44 · supply not checked');
    expect(toOutcomeMessage({ kind: 'no-gain', mode: 'optimize', doneBefore: 402, isSupplyChecked: true }, CATALOG)).toBe('Done 6:42 · no gain');
    expect(toOutcomeMessage({ kind: 'failed', mode: 'optimize', doneBefore: 402, isSupplyChecked: true }, CATALOG)).toBe('Optimize failed. Build unchanged.');
  });

  it('should give the uids the optimized build added', () => {
    expect(toAddedUids(OPENING, better)).toEqual(['s8']);
  });
});
