import { MoltenNumber } from '../molten-number/molten-number.tsx';
import { RemovableMark } from '../removable-mark/removable-mark.tsx';
import { BAR_LABEL_MIN_PX } from '../timeline.constants.ts';
import { toItemButtonProps } from '../timeline.helpers.ts';
import { toBarWidthPx, toLabelRoom, toMoltenChipWidthPx, toVisibleLabel } from './timeline-bar.helpers.ts';
import { useTimelineMetrics } from '../timeline.metrics.ts';
import {
  BAR_STYLES,
  MERCENARY_BUILDING_STYLE,
  MOLTEN_FORM_STYLE,
  MOLTEN_SITE_STYLE,
  MOLTEN_UNIT_STYLE,
  RESEARCH_BUILDING_STYLE,
  TURRET_STYLE,
  WAR_MACHINE_STYLE,
  toErrorFillStyle,
  toHighlightStyle,
  toSelectedStyle,
} from '../timeline.styles.ts';
import type { TimelineItem, TimelineItemEvents, TimeScale } from '../timeline.types.ts';

interface TimelineBarProps {
  item: TimelineItem & { shape: 'building' | 'unit' | 'research' | 'hero' };
  startAt: number;
  endAt: number;
  imageUrl?: string;
  // Room left free at the start of the bar (click mark drawn over it).
  contentInset?: number;
  scale: TimeScale;
  isHighlighted: boolean;
  // Editor: step selected on the timeline.
  isSelected?: boolean;
  events: TimelineItemEvents;
}

const MOLTEN_STYLES = { form: MOLTEN_FORM_STYLE, unit: MOLTEN_UNIT_STYLE, site: MOLTEN_SITE_STYLE };
const LEGION_STYLES = { machine: WAR_MACHINE_STYLE, turret: TURRET_STYLE };

// The entity icon shows from this width; the name needs BAR_LABEL_MIN_PX more.
const ICON_MIN_PX = 20;
const ICON_PX = 15;
// Dark tile behind the icon: most wiki images are light and would melt into the bar color.
const ICON_TILE_STYLE = {
  width: ICON_PX + 2,
  height: ICON_PX + 2,
  padding: 1,
  background: 'rgb(13 13 18 / 0.85)',
  boxShadow: '0 0 0 1px rgb(255 255 255 / 0.25)',
};

export const TimelineBar = ({
  item,
  startAt,
  endAt,
  imageUrl,
  contentInset = 0,
  scale,
  isHighlighted,
  isSelected = false,
  events,
}: TimelineBarProps) => {
  const { rowHeight, barHeight } = useTimelineMetrics();
  const width =
    item.molten === 'form'
      ? toMoltenChipWidthPx(endAt - startAt, contentInset, scale.pixelsPerSecond)
      : toBarWidthPx(endAt - startAt, item.shape === 'unit', contentInset, scale.pixelsPerSecond);
  const shapeStyle = item.isMercenary
    ? MERCENARY_BUILDING_STYLE
    : item.molten
      ? MOLTEN_STYLES[item.molten]
      : item.legion
        ? LEGION_STYLES[item.legion]
        : item.isResearchBuilding
        ? RESEARCH_BUILDING_STYLE
        : BAR_STYLES[item.shape];
  return (
    <RemovableMark item={item} left={startAt * scale.pixelsPerSecond + (item.shiftPx ?? 0)} top={item.row * rowHeight + (rowHeight - barHeight) / 2}>
      <button
        type="button"
        {...toItemButtonProps(item, events)}
        // A molten form is dragged from where it starts (useBarDrag), never a copy of a loop.
        data-molten-uid={item.molten === 'form' && item.occurrence === 0 ? item.stepUid : undefined}
        aria-selected={isSelected || undefined}
        className="relative flex cursor-pointer items-center gap-1 overflow-hidden px-[3px] text-left text-[11px] font-semibold transition-[filter] duration-100 focus-visible:outline-offset-[-2px]"
        style={{
          ...(item.hasError ? toErrorFillStyle(shapeStyle) : shapeStyle),
          ...toHighlightStyle(isHighlighted),
          width,
          height: barHeight,
          // Never wider than the bar: a padding past its width would grow it over the next copy.
          paddingLeft: Math.min(3 + contentInset, Math.max(0, width - 3)),
          ...toSelectedStyle(isSelected),
        }}
      >
        {imageUrl && width >= contentInset + ICON_MIN_PX && (
          <img
            src={imageUrl}
            alt=""
            width={ICON_PX}
            height={ICON_PX}
            className="shrink-0 rounded-[3px] object-contain"
            style={ICON_TILE_STYLE}
          />
        )}
        {width >= contentInset + BAR_LABEL_MIN_PX + (imageUrl ? ICON_PX : 0) + toLabelRoom(item) && (
          <span className="min-w-0 truncate">
            {/* The error never shows by its color alone. */}
            {item.hasError && '✖ '}
            {toVisibleLabel(item)}
          </span>
        )}
        {item.moltenNumbers && <MoltenNumber numbers={item.moltenNumbers} />}
      </button>
    </RemovableMark>
  );
};
