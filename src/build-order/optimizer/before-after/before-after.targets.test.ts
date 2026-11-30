import { describe, expect, it } from 'vitest';
import { BASE, ENTITIES, SENTINEL, context } from '../../engine/engine.fixtures.ts';
import { MAX_BEFORE_AFTER_ROWS } from '../optimizer.constants.ts';
import { toBeforeAfter } from './before-after.helpers.ts';
import type { BeforeAfterTarget, ComparedRun } from './before-after.helpers.ts';

const testContext = context({ entities: ENTITIES });
const OPTIMIZE = { mode: 'optimize' as const };

// [entity, ready time, step uid].
const run = (endTime: number, orders: [string, number | null, string][]): ComparedRun => ({
  endTime,
  orders: orders.map(([entityId, endAt, stepUid]) => ({ entityId, endAt, stepUid, occurrence: 0 })),
});

const compare = (before: ComparedRun, after: ComparedRun, targets: BeforeAfterTarget[]) =>
  toBeforeAfter(OPTIMIZE, 0, { before, after }, testContext, targets).rows;

describe('Before / After card: steps prioritized with ★ (US-010, lot 8)', () => {
  it('should show a row by ★ first, before Done, in the order of the ★, each step against itself', () => {
    const before = run(300, [[SENTINEL.id, 200, 'a'], [SENTINEL.id, 150, 'b'], [SENTINEL.id, 100, 'c']]);
    const after = run(280, [[SENTINEL.id, 120, 'a'], [SENTINEL.id, 140, 'b'], [SENTINEL.id, 90, 'c']]);

    const rows = compare(before, after, [
      { uid: 'b', label: 'Sentinel #2' },
      { uid: 'a', label: 'Sentinel #1' },
    ]);

    expect(rows.slice(0, 3)).toEqual([
      { label: '★ Sentinel #2', before: '2:30', after: '2:20', sense: 'better' },
      { label: '★ Sentinel #1', before: '3:20', after: '2:00', sense: 'better' },
      { label: 'Done', before: '5:00', after: '4:40', sense: 'better' },
    ]);
  });

  it('should never cut a ★ row, the other rows filling what is left of the cap', () => {
    const uids = Array.from({ length: MAX_BEFORE_AFTER_ROWS - 1 }, (_, index) => `t${index}`);
    const targets = uids.map((uid) => ({ uid, label: uid }));
    const sentinels = (start: number) => uids.map((uid, index): [string, number, string] => [SENTINEL.id, start + index, uid]);
    const before = run(900, [...sentinels(100), [BASE.id, 500, 'x'], [BASE.id, 600, 'y']]);
    const after = run(800, [...sentinels(50), [BASE.id, 450, 'x'], [BASE.id, 550, 'y']]);

    const rows = compare(before, after, targets);
    const allTargets = [...targets, { uid: 'x', label: 'x' }, { uid: 'y', label: 'y' }];

    expect(rows).toHaveLength(MAX_BEFORE_AFTER_ROWS);
    expect(rows.filter(({ label }) => label.startsWith('★'))).toHaveLength(MAX_BEFORE_AFTER_ROWS - 1);
    expect(rows.at(-1)?.label).toBe('Done');
    expect(compare(before, after, allTargets).filter(({ label }) => label.startsWith('★'))).toHaveLength(MAX_BEFORE_AFTER_ROWS + 1);
  });

  it('should leave out a ★ that does not change, and show - for one never ready', () => {
    const before = run(300, [[SENTINEL.id, 100, 'a'], [BASE.id, 200, 'b']]);
    const after = run(300, [[SENTINEL.id, 100, 'a'], [BASE.id, null, 'b']]);

    expect(compare(before, after, [{ uid: 'a', label: 'Sentinel' }, { uid: 'b', label: 'Base' }])[0]).toEqual({
      label: '★ Base',
      before: '3:20',
      after: '-',
      sense: 'worse',
    });
    expect(compare(before, after, [{ uid: 'a', label: 'Sentinel' }]).some(({ label }) => label.startsWith('★'))).toBe(false);
  });
});
