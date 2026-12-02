import { ClickIcon } from '../../click-icon/click-icon.tsx';
import { KIND_COLORS, LAVA_COLORS, TURRET_COLORS } from '../../build-order.constants.ts';
import { CHARGE_MARK_STYLE, ENERGY_MARK_STYLE } from '../timeline.styles.ts';
import type { CSSProperties } from 'react';
import type { LegendKind } from '../timeline.types.ts';

interface TimelineLegendProps {
  kinds: LegendKind[];
}

export const TimelineLegend = ({ kinds }: TimelineLegendProps) => (
  <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted" aria-label="Legend">
    {kinds.map((kind) => (
      <li key={kind} className="inline-flex items-center gap-1.5">
        {kind === 'clicked-early' ? (
          <span className="inline-flex items-center" aria-hidden="true">
            <ClickIcon size={15} />
            <span className="w-3" style={{ borderTop: `2px dotted ${KIND_COLORS.click}` }} />
          </span>
        ) : (
          <span aria-hidden="true" className="inline-block" style={SWATCHES[kind]} />
        )}
        {LABELS[kind]}
      </li>
    ))}
  </ul>
);

const LABELS: Record<LegendKind, string> = {
  building: 'Building',
  'research-building': 'Research building',
  'molten-core': 'Molten Core',
  unit: 'Unit',
  research: 'Research',
  mercenary: 'Mercenary (instant)',
  'mercenary-slot': 'Mercenary slot available',
  'production-charge': 'Production charge available',
  'clicked-early': 'Clicked, waiting to start',
  idle: 'Idle, no order',
  hero: 'Hero',
  misc: 'Misc',
  molten: 'Molten unit',
  'molten-order': 'Molten order',
  'molten-energy': 'Molten Core energy available',
  'war-machine': 'Unit built as a building',
  turret: 'Turret',
};

const BUILDING_SWATCH: CSSProperties = {
  width: 18,
  height: 10,
  background: KIND_COLORS.building,
  clipPath: 'polygon(4px 0,100% 0,100% calc(100% - 4px),calc(100% - 4px) 100%,0 100%,0 4px)',
};

const SWATCHES: Record<Exclude<LegendKind, 'clicked-early'>, CSSProperties> = {
  building: BUILDING_SWATCH,
  'research-building': { ...BUILDING_SWATCH, background: KIND_COLORS.research },
  'molten-core': { ...BUILDING_SWATCH, background: LAVA_COLORS.pale },
  unit: { width: 18, height: 10, background: KIND_COLORS.unit, borderRadius: 3 },
  research: {
    width: 18,
    height: 10,
    border: `1.5px solid ${KIND_COLORS.research}`,
    background: `repeating-linear-gradient(135deg, color-mix(in srgb, ${KIND_COLORS.research} 35%, transparent) 0 2px, transparent 2px 5px)`,
  },
  mercenary: { width: 10, height: 10, background: KIND_COLORS.mercenary, transform: 'rotate(45deg)' },
  'mercenary-slot': { width: 2, height: 12, background: KIND_COLORS.mercenary },
  'production-charge': CHARGE_MARK_STYLE,
  hero: { width: 18, height: 10, background: KIND_COLORS.hero, borderRadius: 6 },
  misc: { width: 10, height: 10, background: KIND_COLORS.misc, transform: 'rotate(45deg)' },
  molten: {
    width: 18,
    height: 10,
    borderRadius: 3,
    background: `linear-gradient(180deg, ${LAVA_COLORS.glow}, ${KIND_COLORS.molten})`,
    boxShadow: `0 0 4px ${KIND_COLORS.molten}`,
  },
  'molten-order': { width: 14, height: 14, borderRadius: 7, background: LAVA_COLORS.dark, border: `1.5px solid ${KIND_COLORS.molten}` },
  'molten-energy': ENERGY_MARK_STYLE,
  'war-machine': { ...BUILDING_SWATCH, background: TURRET_COLORS.machine },
  turret: {
    width: 18,
    height: 10,
    borderRadius: 3,
    background: TURRET_COLORS.turret,
    border: `1.5px solid ${TURRET_COLORS.turretEdge}`,
  },
  idle: {
    width: 18,
    height: 10,
    border: `1px solid color-mix(in srgb, ${KIND_COLORS.idle} 50%, transparent)`,
    background: `repeating-linear-gradient(135deg, color-mix(in srgb, ${KIND_COLORS.idle} 55%, transparent) 0 2px, transparent 2px 5px)`,
  },
};
