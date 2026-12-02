import { describe, expect, it } from 'vitest';
import { BASE, ENTITIES, HARVESTER, LAB, SENTINEL, context, entity } from '../../engine/engine.fixtures.ts';
import { toBeforeAfter } from './before-after.helpers.ts';
import type { ComparedRun } from './before-after.helpers.ts';

const HERO = entity('hero/kraegar', { kind: 'hero', category: 'hero' });
const MOLTEN = entity('upgrade/molten-sentinel', { kind: 'upgrade', category: 'molten', duration: 0 });
const TURRET = entity('upgrade/flame-turret', { kind: 'upgrade', category: 'turret', duration: 20 });
const testContext = context({ entities: [...ENTITIES, HERO, MOLTEN, TURRET] });
const OPTIMIZE = { mode: 'optimize' as const };

const run = (endTime: number, orders: [string, number | null][]): ComparedRun => ({
  endTime,
  orders: orders.map(([entityId, endAt]) => ({ entityId, endAt })),
});

const compare = (before: ComparedRun, after: ComparedRun) => toBeforeAfter(OPTIMIZE, 0, { before, after }, testContext).rows;

describe('Before / After card (US-010, lot 7)', () => {
  it('should pair the n-th ready order of an entity with the n-th one when the steps swapped places', () => {
    const before = run(300, [[SENTINEL.id, 150], [SENTINEL.id, 100]]);
    const after = run(300, [[SENTINEL.id, 90], [SENTINEL.id, 150]]);

    const rows = compare(before, after);

    expect(rows).toContainEqual({ label: '1st Sentinel', before: '1:40', after: '1:30', sense: 'better' });
  });

  it('should show only the rows that change by a whole second, Done and each base first', () => {
    const before = run(400.2, [[BASE.id, 200], [BASE.id, 300], [LAB.id, 50.4]]);
    const after = run(380, [[BASE.id, 190], [BASE.id, 300], [LAB.id, 50.1]]);

    const rows = compare(before, after);

    expect(rows).toEqual([
      { label: 'Done', before: '6:40', after: '6:20', sense: 'better' },
      { label: 'Base', before: '3:20', after: '3:10', sense: 'better' },
    ]);
  });

  it('should show - and get worse when the applied build has no such order', () => {
    const before = run(300, [[HERO.id, 250]]);
    const after = run(300, [[HERO.id, null]]);

    const rows = compare(before, after);

    expect(rows).toEqual([{ label: 'Kraegar', before: '4:10', after: '-', sense: 'worse' }]);
  });

  it('should show each molten form that changes, after the heroes (Mazar 2026-12-02)', () => {
    const before = run(300, [[HERO.id, 250], [MOLTEN.id, 113], [MOLTEN.id, 160]]);
    const after = run(300, [[HERO.id, 240], [MOLTEN.id, 113], [MOLTEN.id, 149]]);

    const rows = compare(before, after);

    expect(rows).toEqual([
      { label: 'Kraegar', before: '4:10', after: '4:00', sense: 'better' },
      { label: `${MOLTEN.name} #2`, before: '2:40', after: '2:29', sense: 'better' },
    ]);
  });

  it('should show each turret that changes, a later one as worse (Mazar 2026-12-02)', () => {
    const before = run(600, [[TURRET.id, 347], [TURRET.id, 400]]);
    const after = run(600, [[TURRET.id, 298], [TURRET.id, 415]]);

    const rows = compare(before, after);

    expect(rows).toEqual([
      { label: TURRET.name, before: '5:47', after: '4:58', sense: 'better' },
      { label: `${TURRET.name} #2`, before: '6:40', after: '6:55', sense: 'worse' },
    ]);
  });

  it('should keep the rows that get worse when more than 8 rows change', () => {
    const bases = (first: number) => Array.from({ length: 8 }, (_, rank): [string, number] => [BASE.id, first + rank * 10]);
    const before = run(500, [...bases(100), [SENTINEL.id, 200], [LAB.id, 60]]);
    const after = run(490, [...bases(95), [SENTINEL.id, 210], [LAB.id, 70]]);

    const rows = compare(before, after);

    expect(rows.map(({ label }) => label)).toEqual(['Done', 'Base', 'Base #2', 'Base #3', 'Base #4', 'Base #5', '1st Sentinel', '1st Lab']);
  });

  it('should count the most numerous unit and the harvesters at 1/3 and 2/3 of the original Done, to the minute', () => {
    const before = run(545, [[SENTINEL.id, 100], [SENTINEL.id, 200], [SENTINEL.id, 300], [HARVESTER.id, 30], [HARVESTER.id, 250]]);
    const after = run(545, [[SENTINEL.id, 100], [SENTINEL.id, 200], [SENTINEL.id, 370], [HARVESTER.id, 30], [HARVESTER.id, 170]]);

    const rows = compare(before, after);

    expect(rows).toEqual([
      { label: 'Sentinel at 3:00 / 6:00', before: '1 / 3', after: '1 / 2', sense: 'worse' },
      { label: 'Harvester at 3:00 / 6:00', before: '1 / 2', after: '2 / 2', sense: 'better' },
    ]);
  });

  it('should count what moved, was removed and added, leaving out a count at 0', () => {
    const same = run(300, []);

    const rework = toBeforeAfter({ mode: 'rework', reworked: { movedUids: ['a', 'b'], removedCount: 1 } }, 3, { before: same, after: same }, testContext);
    const optimize = toBeforeAfter(OPTIMIZE, 2, { before: same, after: same }, testContext);

    expect(rework).toMatchObject({ title: 'Rework', counts: '2 moved · 1 removed · 3 added' });
    expect(optimize).toMatchObject({ title: 'Optimize', counts: '2 added' });
  });
});
