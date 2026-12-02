import { formatClock } from '../build-order.helpers.ts';
import { toSlotMarks } from './slot-marks/slot-marks.helpers.ts';
import { toClickMarkAt, toContentInset } from './click-wait/click-wait.helpers.ts';
import { toBarWidthPx, toMoltenChipWidthPx } from './timeline-bar/timeline-bar.helpers.ts';
import { MISC_LANE_ID } from '../engine/engine.constants.ts';
import { MOLTEN_SITE_ID } from '../game-data/game-data.constants.ts';
import { MOLTEN_CHIP_GAP_PX, POINT_MARK_PX, SETUP_HERO_KEY } from './timeline.constants.ts';
import { packRows } from './timeline.helpers.ts';
import { toMiscMarkAt, toMiscMarkPx } from './timeline.misc.ts';
import type { Lane } from '../engine/engine.types.ts';
import type { DisplayLane, TimelineItem, TimeScale } from './timeline.types.ts';

// One lane per building instance: the building bar, then everything it produces or researches on the same lane.
// Lanes go top to bottom in the order their first bar starts (start, else click), like the setup hero, which
// gets its own lane at its spawn time (Mazar 2026-11-14): a building clicked early sits at its real start.
// The starting base always comes first, even with nothing made there; its name on the left is enough, no bar
// (Mazar 2026-11-17).
export const toProducerLanes = (items: TimelineItem[], engineLanes: Lane[], scale: TimeScale): DisplayLane[] => {
  const groups = new Map<string, TimelineItem[]>();
  const startingLaneId = engineLanes.find(({ isStarting }) => isStarting)?.id;
  if (startingLaneId !== undefined) groups.set(startingLaneId, []);
  const fallbackId = startingLaneId ?? engineLanes[0]?.id ?? SETUP_HERO_KEY;
  for (const item of items) {
    const id = toGroupId(item, fallbackId);
    groups.set(id, [...(groups.get(id) ?? []), item]);
  }
  const engineLaneById = new Map(engineLanes.map((lane) => [lane.id, lane]));
  const engineRank = new Map(engineLanes.map(({ id }, index) => [id, index]));
  const lanes = [...groups.entries()]
    .map(([id, laneItems]) => ({ id, laneItems, beginsAt: isPinnedLane(id, startingLaneId) ? -Infinity : Math.min(...laneItems.map(toStartAt)) }))
    .sort((a, b) => a.beginsAt - b.beginsAt || (engineRank.get(a.id) ?? Infinity) - (engineRank.get(b.id) ?? Infinity))
    .map(({ id, laneItems }) => {
      const placed = toPlacedItems(laneItems, scale, engineLaneById.get(id)?.entityId === MOLTEN_SITE_ID);
      return {
        id,
        ...toLaneTitle(id, engineLaneById.get(id)),
        rowCount: Math.max(1, ...placed.map(({ row }) => row + 1)),
        items: placed,
        slotMarks: toSlotMarks(engineLaneById.get(id)?.stacks),
        ...(engineLaneById.get(id)?.energy && { energy: engineLaneById.get(id)?.energy }),
      };
    });
  return lanes;
};

// One interval per order, from its click (else its never-starts mark) to the end of its mark: a chip wider than its time
// (Kieirra 2026-11-19) takes the next row rather than covering the next mark. The molten forms started on a Molten Core
// lane (Mazar 2026-11-21) stay on its first row: their numbers tell them apart. Its forms that never start go below, a
// row each, like any never-starts mark; a form elsewhere (no Molten Core) is placed as any other mark.
const toPlacedItems = (items: TimelineItem[], scale: TimeScale, isMoltenSite: boolean): TimelineItem[] => {
  const siteForms = isMoltenSite ? items.filter(({ molten }) => molten === 'form') : [];
  const rowForms = siteForms.filter(({ startAt }) => startAt !== null);
  const waitingForms = siteForms.filter(({ startAt }) => startAt === null);
  const others = items.filter((item) => !siteForms.includes(item));
  const placed = new Map(toPackedItems(others, scale).map((item, index) => [others[index], item]));
  const firstRow = [...placed.values()].filter(({ row }) => row === 0);
  for (const form of toMoltenRow(rowForms, scale, firstRow)) placed.set(form.item, form.placed);
  const nextRow = Math.max(0, ...[...placed.values()].map(({ row }) => row + 1));
  toPackedItems(waitingForms, scale).forEach((item, index) => placed.set(waitingForms[index], { ...item, row: nextRow + item.row }));
  return items.map((item) => placed.get(item) ?? { ...item, row: 0 });
};

const toPackedItems = (items: TimelineItem[], scale: TimeScale) => {
  const rows = packRows(items.map((item) => ({ start: toBeginAt(item), end: toMarkEnd(item, scale) })));
  return items.map((item, index) => ({ ...item, row: rows[index] }));
};

// Each form stands at its start on the first row, pushed right just past the form before it, or past a mark of that row
// it would cover; it may touch that mark, as any bar does. A form pushed right has its click mark no more on its start:
// its chip leaves no room for it (toContentInset).
const toMoltenRow = (items: TimelineItem[], scale: TimeScale, firstRow: TimelineItem[]) => {
  const pps = scale.pixelsPerSecond;
  const marks = firstRow.map((item) => ({ left: toBeginAt(item) * pps, right: toMarkEnd(item, scale) * pps }));
  let right = -Infinity;
  const shifts = new Map<TimelineItem, number>();
  for (const item of [...items].sort((a, b) => toStartAt(a) - toStartAt(b))) {
    const left = toStartAt(item) * pps;
    const seconds = (item.endAt ?? toStartAt(item)) - toStartAt(item);
    const width = toMoltenChipWidthPx(seconds, toContentInset(item, toClickMarkAt(item), scale), pps);
    const covered = marks.filter((mark) => mark.left < left + width && mark.right > left).map((mark) => mark.right);
    const shift = Math.max(0, right + MOLTEN_CHIP_GAP_PX - left, ...covered.map((markRight) => markRight - left));
    shifts.set(item, shift);
    right = left + shift + (shift > 0 ? toMoltenChipWidthPx(seconds, 0, pps) : width);
  }
  return items.map((item) => ({ item, placed: { ...item, row: 0, ...((shifts.get(item) ?? 0) > 0 && { shiftPx: shifts.get(item) }) } }));
};

// No lane at all only without a starting base: such an order joins the first lane (Kieirra 2026-11-19).
const toGroupId = ({ stepUid, laneId }: TimelineItem, fallbackId: string) => (stepUid === SETUP_HERO_KEY ? SETUP_HERO_KEY : (laneId ?? fallbackId));

// Starting base first, the Misc lane next: both begin at -Infinity, the engine rank puts the base first.
const isPinnedLane = (id: string, startingLaneId?: string) => id === startingLaneId || id === MISC_LANE_ID;

// A recruit keeps room for its label; a Misc mark, for the whole of its label or icon from its time, whatever its wait
// before: no other mark shows on its row there.
const toMarkEnd = (item: TimelineItem, scale: TimeScale) => {
  if (item.shape === 'misc') return toMiscMarkAt(item) + toMiscMarkPx(item) / scale.pixelsPerSecond;
  const end = item.endAt ?? scale.totalSeconds;
  if (item.shape === 'mercenary') return Math.max(end, toBeginAt(item) + POINT_MARK_PX / scale.pixelsPerSecond);
  if (item.startAt === null) return end;
  const inset = toContentInset(item, toClickMarkAt(item), scale);
  if (item.molten === 'form') return Math.max(end, item.startAt + toMoltenChipWidthPx(end - item.startAt, inset, scale.pixelsPerSecond) / scale.pixelsPerSecond);
  const width = toBarWidthPx(end - item.startAt, item.shape === 'unit', inset, scale.pixelsPerSecond);
  return Math.max(end, item.startAt + width / scale.pixelsPerSecond);
};

const toBeginAt = ({ clickAt, startAt, neverStartsFrom }: TimelineItem) => clickAt ?? startAt ?? neverStartsFrom;

const toStartAt = ({ clickAt, startAt, neverStartsFrom }: TimelineItem) => startAt ?? clickAt ?? neverStartsFrom;

const toLaneTitle = (id: string, lane: Lane | undefined) => {
  if (id === SETUP_HERO_KEY) return { label: 'Hero', summary: 'picked at start' };
  if (id === MISC_LANE_ID) return { label: 'Misc', summary: '' };
  if (!lane) return { label: id, summary: '' };
  return { label: lane.label, summary: lane.isStarting ? 'starting base' : `ready ${formatClock(lane.readyAt)}` };
};
