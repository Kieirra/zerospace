import { describe, expect, it } from 'vitest';
import { LINK_INSET_PX, toMoltenLinks } from './molten-links.helpers.ts';
import type { TimelineItem } from '../timeline.types.ts';

// Lava link of a molten form to its unit (Mazar 2026-11-21). 2 px per second, rows of 24 px, bars of 18, a 1 px border on
// top of each lane: Xyther Assembler (top 1), Molten Core with its forms (top 26).
const METRICS = { rowHeight: 24, barHeight: 18 };

const item = (stepUid: string, startAt: number | null, fields: Partial<TimelineItem> = {}): TimelineItem => ({
  stepUid,
  occurrence: 0,
  entityId: 'the-xol/unit/xyther',
  count: 1,
  shape: 'unit',
  isMercenary: false,
  isResearchBuilding: false,
  laneId: 'lane:b2',
  label: 'Xyther',
  where: 'Xyther Assembler',
  clickAt: startAt,
  startAt,
  endAt: startAt,
  waitLabel: null,
  isClickedEarly: false,
  hasClickTime: false,
  neverStartsFrom: 0,
  hasError: false,
  row: 0,
  ...fields,
});

const form = (startAt: number | null, fields: Partial<TimelineItem> = {}) =>
  item('u9', startAt, { molten: 'form', moltenOf: 'u1#0', laneId: 'lane:b3', label: 'Molten Xyther', ...fields });

const lanes = (unit: TimelineItem[], molten: TimelineItem[]) => [
  { id: 'lane:b2', rowCount: 1, items: unit },
  { id: 'lane:b3', rowCount: 1, items: molten },
];

describe('Molten links', () => {
  // Between the chips of the Xyther Assembler (4..22) and those of the Molten Core (29..47): the middle at 25.5.
  it('should go down from the unit, along the middle of the space above the chips of the row of its form, then into it', () => {
    const links = toMoltenLinks(lanes([item('u1', 60)], [form(110, { moltenNumbers: [3] })]), 2, METRICS);
    const x = 120 + LINK_INSET_PX;
    const formX = 220 + LINK_INSET_PX;

    expect(links).toEqual([
      {
        key: 'u9#0',
        stepUids: ['u9', 'u1'],
        segments: [
          { x1: x, y1: 22, x2: x, y2: 25.5 },
          { x1: x, y1: 25.5, x2: formX, y2: 25.5 },
          { x1: formX, y1: 25.5, x2: formX, y2: 29 },
        ],
      },
    ]);
  });

  it('should never cross the other molten forms of the row (Mazar 2026-12-02)', () => {
    const others = [140, 150, 160].map((at, index) => form(at, { stepUid: `u${10 + index}`, moltenOf: undefined }));
    const [link] = toMoltenLinks(lanes([item('u1', 60)], [...others, form(170)]), 2, METRICS);
    const crosses = (segment: { y1: number; y2: number }) => Math.max(segment.y1, segment.y2) > 29 && Math.min(segment.y1, segment.y2) < 47;

    expect(link?.segments.filter(crosses)).toEqual([]);
  });

  it('should run between two rows of the same lane at their edge, no border between them', () => {
    const [link] = toMoltenLinks(
      [
        { id: 'lane:b2', rowCount: 1, items: [item('u1', 60)] },
        { id: 'lane:b3', rowCount: 2, items: [form(110, { row: 1 })] },
      ],
      2,
      METRICS,
    );

    // Molten Core rows 26..50 and 50..74: chips 29..47 and 53..71, the middle at 50.
    expect(link?.segments[1]).toEqual({ x1: 128, y1: 50, x2: 228, y2: 50 });
  });

  it('should end on a form pushed right', () => {
    const links = toMoltenLinks(lanes([item('u1', 60)], [form(110, { shiftPx: 42 })]), 2, METRICS);

    expect(links[0]?.segments[2]).toEqual({ x1: 270, y1: 25.5, x2: 270, y2: 29 });
  });

  it('should come up from below when the unit is on a lane under the Molten Core', () => {
    const [link] = toMoltenLinks(
      [
        { id: 'lane:b3', rowCount: 1, items: [form(110, { laneId: 'lane:b3' })] },
        { id: 'lane:b2', rowCount: 1, items: [item('u1', 60)] },
      ],
      2,
      METRICS,
    );

    // Molten Core chips 4..22, the Xyther Assembler ones 29..47: the middle at 25.5.
    expect(link?.segments.map(({ y2 }) => y2)).toEqual([25.5, 25.5, 22]);
  });

  it('should draw a straight line from the unit when the form starts within the unit chip', () => {
    const [link] = toMoltenLinks(lanes([item('u1', 60)], [form(62)]), 2, METRICS);

    expect(link?.segments).toEqual([{ x1: 128, y1: 22, x2: 128, y2: 29 }]);
  });

  it('should draw nothing for a form that never starts, nor without its unit', () => {
    expect(toMoltenLinks(lanes([item('u1', 60)], [form(null)]), 2, METRICS)).toEqual([]);
    expect(toMoltenLinks(lanes([], [form(110)]), 2, METRICS)).toEqual([]);
  });
});
