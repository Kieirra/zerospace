import { formatClock } from '../../build-order.helpers.ts';
import { KIND_COLORS } from '../../build-order.constants.ts';
import { CHARGE_MARK_STYLE } from '../timeline.styles.ts';
import { toSlotMarkTitle } from './slot-marks.helpers.ts';
import type { SlotMark, TimeScale } from '../timeline.types.ts';

interface SlotMarksProps {
  marks: SlotMark[];
  scale: TimeScale;
}

// Mercenary-color line across the lane of a mercenary building each time one of its slots can be spent. A production
// charge of a Xol producer (Mazar 2026-11-21) is a small blue notch hanging from the top of its lane instead: never a
// line across the lane.
export const SlotMarks = ({ marks, scale }: SlotMarksProps) =>
  marks.map((mark) => (
    <span
      key={mark.t}
      title={toSlotMarkTitle(mark, formatClock(mark.t))}
      data-hover-mark=""
      className={mark.isProductionCharge ? 'absolute top-0' : 'absolute inset-y-0'}
      style={
        mark.isProductionCharge
          ? {
              ...CHARGE_MARK_STYLE,
              left: mark.t * scale.pixelsPerSecond - CHARGE_MARK_STYLE.width / 2,
              zIndex: 1,
            }
          : { left: mark.t * scale.pixelsPerSecond - 1, width: 2, background: KIND_COLORS.mercenary, zIndex: 1 }
      }
    />
  ));
