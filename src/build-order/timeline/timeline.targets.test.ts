import { describe, expect, it, vi } from 'vitest';
import { BARRACKS, CATALOG, SENTINEL, order, result } from './timeline.fixtures.ts';
import { toItemButtonProps, toTimelineItems } from './timeline.helpers.ts';
import type { Build } from '../build-order.types.ts';

// A ★ Sentinel in a loop on the Barracks, made again at 1:06 (US-010, lot 8).
const BUILD: Pick<Build, 'timed' | 'queued'> = {
  timed: [{ uid: 's1', entityId: BARRACKS.id, at: 0 }],
  queued: [{ uid: 's2', entityId: SENTINEL.id, producerUid: 's1', repeat: true, targetRank: 1 }],
};
const ORDERS = [
  order('s1', BARRACKS, { laneId: 'lane:s1', clickAt: 0, startAt: 0, endAt: 30 }),
  order('s2', SENTINEL, { laneId: 'lane:s1', clickAt: 30, startAt: 30, endAt: 66 }),
  order('s2', SENTINEL, { occurrence: 1, laneId: 'lane:s1', clickAt: 66, startAt: 70, endAt: 106 }),
];

describe('toTimelineItems for a ★ target (US-010, lot 8)', () => {
  const items = toTimelineItems(result({ orders: ORDERS }), CATALOG, BUILD);

  it('should mark the step of the target, never its copies nor the other steps', () => {
    expect(items.map(({ stepUid, occurrence, isTarget }) => [stepUid, occurrence, isTarget])).toEqual([
      ['s1', 0, undefined],
      ['s2', 0, true],
      ['s2', 1, undefined],
    ]);
  });

  it('should say Prioritized in the label read of its mark', () => {
    const events = { onEnter: vi.fn(), onLeave: vi.fn(), onOpen: vi.fn(), onToggle: vi.fn() };

    expect(toItemButtonProps(items[1], events)['aria-label']).toMatch(/^Prioritized ∞ Sentinel,/);
  });
});
