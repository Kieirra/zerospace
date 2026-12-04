import { MIN_CHIP_PX, MOLTEN_CHIP_PX } from '../timeline.constants.ts';
import {
  BAR_STYLES,
  MERCENARY_BUILDING_STYLE,
  MOLTEN_FORM_STYLE,
  MOLTEN_SITE_STYLE,
  MOLTEN_UNIT_STYLE,
  RESEARCH_BUILDING_STYLE,
  TURRET_STYLE,
  WAR_MACHINE_STYLE,
} from '../timeline.styles.ts';
import type { TimelineItem } from '../timeline.types.ts';

type BarItem = TimelineItem & { shape: 'building' | 'unit' | 'research' | 'hero' };

const MOLTEN_STYLES = { form: MOLTEN_FORM_STYLE, unit: MOLTEN_UNIT_STYLE, site: MOLTEN_SITE_STYLE };
const LEGION_STYLES = { machine: WAR_MACHINE_STYLE, turret: TURRET_STYLE };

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

// Width of the mark of an item: a molten form is a chip, any other step a bar.
export const toItemWidthPx = (item: BarItem, seconds: number, contentInset: number, pixelsPerSecond: number) =>
  item.molten === 'form'
    ? toMoltenChipWidthPx(seconds, contentInset, pixelsPerSecond)
    : toBarWidthPx(seconds, item.shape === 'unit', contentInset, pixelsPerSecond);

// Colors of a bar: a mercenary building, a molten mark, a Terror Tank, a Dreadnought or a turret, a research building,
// else those of its shape.
export const toBarShapeStyle = (item: BarItem) => {
  if (item.isMercenary) return MERCENARY_BUILDING_STYLE;
  if (item.molten) return MOLTEN_STYLES[item.molten];
  if (item.legion) return LEGION_STYLES[item.legion];
  if (item.isResearchBuilding) return RESEARCH_BUILDING_STYLE;
  return BAR_STYLES[item.shape];
};

// Name on a bar, a hero crowned.
export const toVisibleLabel = (item: TimelineItem) => (item.shape === 'hero' ? `♛ ${item.label}` : item.label);

// Room the name needs past the icon: none for a molten form, which shows its icon and number only (Mazar 2026-11-21): its
// lava says « Molten ».
export const toLabelRoom = (item: TimelineItem) => (item.molten === 'form' ? Infinity : 0);
