import { formatClock } from '../../build-order.helpers.ts';
import { ENERGY_MARK_STYLE } from '../timeline.styles.ts';
import { toEnergyMarks, toEnergyMarkTitle } from './energy-marks.helpers.ts';
import type { EnergyGauge } from '../../engine/engine.types.ts';
import type { TimeScale } from '../timeline.types.ts';

interface EnergyMarksProps {
  energy: EnergyGauge;
  scale: TimeScale;
}

// Molten Core energy (Mazar 2026-11-21), on the principle of the mercenary slots but never their orange line across the
// lane: a small lava triangle standing on the bottom of the Molten Core lane each time its energy comes back.
export const EnergyMarks = ({ energy, scale }: EnergyMarksProps) =>
  toEnergyMarks(energy).map((mark) => (
    <span
      key={mark.t}
      title={toEnergyMarkTitle(mark, formatClock(mark.t))}
      data-hover-mark=""
      className="absolute bottom-0"
      style={{
        ...ENERGY_MARK_STYLE,
        left: mark.t * scale.pixelsPerSecond - ENERGY_MARK_STYLE.width / 2,
        zIndex: 1,
      }}
    />
  ));
