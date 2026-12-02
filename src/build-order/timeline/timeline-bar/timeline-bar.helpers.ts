import { MIN_CHIP_PX, MOLTEN_CHIP_PX } from '../timeline.constants.ts';
import type { TimelineItem } from '../timeline.types.ts';

// Room left at the end of a unit bar: copies made one after another read one by one, even too short for their
// name (harvesters, Mazar 2026-11-17).
const UNIT_GAP_PX = 2;

// Width of a bar: its time on the axis, one chip at least past the click mark drawn on its start (Kieirra 2026-11-19),
// so that a short or instant step keeps its icon, the start of its name and room to click it.
export const toBarWidthPx = (seconds: number, isUnit: boolean, contentInset: number, pixelsPerSecond: number) =>
  Math.max(MIN_CHIP_PX + contentInset, seconds * pixelsPerSecond - (isUnit ? UNIT_GAP_PX : 0));

// Width of a molten form chip (Mazar 2026-11-21): its time, one molten chip at least past the click mark on its start.
// The same width places the chip on its lane (toProducerLanes) and draws it (TimelineBar).
export const toMoltenChipWidthPx = (seconds: number, contentInset: number, pixelsPerSecond: number) =>
  Math.max(MOLTEN_CHIP_PX + contentInset, seconds * pixelsPerSecond);

// Name on a bar, a hero crowned.
export const toVisibleLabel = (item: TimelineItem) => (item.shape === 'hero' ? `♛ ${item.label}` : item.label);

// Room the name needs past the icon: none for a molten form, which shows its icon and number only (Mazar 2026-11-21): its
// lava says « Molten ».
export const toLabelRoom = (item: TimelineItem) => (item.molten === 'form' ? Infinity : 0);
