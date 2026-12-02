import { KIND_COLORS } from '../../build-order.constants.ts';
import { LABEL_COLUMN_PX } from '../timeline.constants.ts';
import { toItemKey } from '../timeline.helpers.ts';
import type { CSSProperties } from 'react';
import type { TimelineMetrics } from '../timeline.metrics.ts';
import type { DisplayLane, TimelineItem } from '../timeline.types.ts';

// A segment of a link, in pixels of the lanes block (label column excluded): vertical when x1 === x2, else horizontal.
export interface LinkSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface MoltenLink {
  key: string;
  // Steps the link joins: the form, and the unit it made molten; hovering or selecting one of them draws it in full.
  stepUids: string[];
  segments: LinkSegment[];
}

// Where a link leaves a chip: a few pixels after its start, past the click mark.
export const LINK_INSET_PX = 8;

// Border line at the top of each lane row.
const LANE_BORDER_PX = 1;

type LinkLane = Pick<DisplayLane, 'id' | 'rowCount' | 'items'>;

// Link of each molten form, on the lane of its Molten Core, to the unit it made molten (Mazar 2026-11-21), in pixels of
// the lanes block, the lanes stacked, each one a border then its rows: down (up when its lane is below) from the unit to
// the middle of the space between the chips of the row of the form and those of the row above (below) it, along it, then
// into the form. It never crosses the other molten forms of that row, side by side, nor hugs the chips on either side
// (Mazar 2026-12-02). A straight vertical line when the form starts within the unit chip.
// Nothing for a link whose end never starts or is not on the timeline.
export const toMoltenLinks = (lanes: LinkLane[], pixelsPerSecond: number, { rowHeight, barHeight }: Pick<TimelineMetrics, 'rowHeight' | 'barHeight'>) => {
  const placed = new Map<string, { item: TimelineItem; top: number; rowCount: number }>();
  let top = 0;
  for (const lane of lanes) {
    for (const item of lane.items) placed.set(toItemKey(item), { item, top: top + LANE_BORDER_PX, rowCount: lane.rowCount });
    top += LANE_BORDER_PX + lane.rowCount * rowHeight;
  }
  const middleOf = (item: TimelineItem, laneTop: number) => laneTop + item.row * rowHeight + rowHeight / 2;
  // The edge of a chip facing a point below (+1) or above (-1) it.
  const edgeOf = (item: TimelineItem, laneTop: number, side: 1 | -1) => middleOf(item, laneTop) + (side * barHeight) / 2;
  // Middle of the space between the chips of the row of `item` and those of the row above (+1) or below (-1) it: the
  // edge of the row, or the middle of the border line when that row is on another lane.
  const gapOf = (item: TimelineItem, laneTop: number, rowCount: number, side: 1 | -1) => {
    const isLaneEdge = side === 1 ? item.row === 0 : item.row === rowCount - 1;
    const edge = middleOf(item, laneTop) - (side * rowHeight) / 2;
    return isLaneEdge ? edge - (side * LANE_BORDER_PX) / 2 : edge;
  };
  return [...placed.values()].flatMap(({ item: form, top: formTop, rowCount }): MoltenLink[] => {
    if (form.molten !== 'form' || form.startAt === null) return [];
    const formLeft = form.startAt * pixelsPerSecond + (form.shiftPx ?? 0);
    const unit = form.moltenOf === undefined ? undefined : placed.get(form.moltenOf);
    if (!unit || unit.item.startAt === null) return [];
    const x = unit.item.startAt * pixelsPerSecond + LINK_INSET_PX;
    const side = formTop + form.row * rowHeight > unit.top + unit.item.row * rowHeight ? 1 : -1;
    const y1 = edgeOf(unit.item, unit.top, side);
    const formEdge = edgeOf(form, formTop, side === 1 ? -1 : 1);
    const gap = gapOf(form, formTop, rowCount, side);
    const formX = formLeft + LINK_INSET_PX;
    const segments: LinkSegment[] =
      formLeft > x
        ? [
            { x1: x, y1, x2: x, y2: gap },
            { x1: x, y1: gap, x2: formX, y2: gap },
            { x1: formX, y1: gap, x2: formX, y2: formEdge },
          ]
        : [{ x1: x, y1, x2: x, y2: formEdge }];
    return [{ key: toItemKey(form), stepUids: [form.stepUid, unit.item.stepUid], segments }];
  });
};

const GLOW = `0 0 4px color-mix(in srgb, ${KIND_COLORS.molten} 70%, transparent)`;

const THICKNESS_PX = 2;

// Lava line of a segment, placed past the label column.
export const toSegmentStyle = ({ x1, y1, x2, y2 }: LinkSegment): CSSProperties => {
  const isVertical = x1 === x2;
  return {
    left: LABEL_COLUMN_PX + Math.min(x1, x2) - (isVertical ? THICKNESS_PX / 2 : 0),
    top: Math.min(y1, y2) - (isVertical ? 0 : THICKNESS_PX / 2),
    width: isVertical ? THICKNESS_PX : Math.abs(x2 - x1),
    height: isVertical ? Math.abs(y2 - y1) : THICKNESS_PX,
    background: KIND_COLORS.molten,
    boxShadow: GLOW,
    zIndex: 1,
  };
};
