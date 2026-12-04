import { MOLTEN_ENERGY_COSTS } from '../../game-data/game-data.constants.ts';
import type { EnergyGauge } from '../../engine/engine.types.ts';
import type { LaneNote, LegendKind } from '../timeline.types.ts';

interface EnergyMark {
  t: number;
  value: number;
  max: number;
}

// Each time a Molten Core gets the energy for one more form (Mazar 2026-11-21), like the slots of a mercenary building:
// its starting energy when its construction ends, then each time its recharge (3 every 3 s, Mazar 2026-12-02) passes a step of the
// cheapest form, 50 for a Roller. A spend, and a gain that passes no step, draw no mark.
export const toEnergyMarks = ({ max, points }: EnergyGauge): EnergyMark[] =>
  points.flatMap(({ t, value }, index) =>
    index === 0 || toStep(value) > toStep(points[index - 1].value) ? [{ t, value: toStep(value) * ENERGY_STEP, max }] : [],
  );

// The cheapest molten form: a mark each time the energy passes a multiple of it.
const ENERGY_STEP = Math.min(...Object.values(MOLTEN_ENERGY_COSTS));

const toStep = (value: number) => Math.floor(value / ENERGY_STEP);

// 'Molten Core energy 3:12 · 100/100'
export const toEnergyMarkTitle = ({ value, max }: EnergyMark, clock: string) => `Molten Core energy ${clock} · ${value}/${max}`;

// Right label of a Molten Core lane: 'energy 50/100', its energy at the end of the build.
export const toEnergyNote = ({ max, points }: EnergyGauge): LaneNote => ({ text: `energy ${points.at(-1)?.value ?? max}/${max}`, tone: 'muted' });

// The legend shows the energy marks of the Molten Cores (Mazar 2026-11-21) when a lane has energy, after the molten entries.
export const withEnergyLegend = (kinds: LegendKind[], lanes: { energy?: unknown }[]): LegendKind[] => {
  if (!lanes.some(({ energy }) => energy !== undefined)) return kinds;
  const index = Math.max(kinds.indexOf('molten'), kinds.indexOf('molten-order'));
  return index === -1 ? [...kinds, 'molten-energy'] : [...kinds.slice(0, index + 1), 'molten-energy', ...kinds.slice(index + 1)];
};
