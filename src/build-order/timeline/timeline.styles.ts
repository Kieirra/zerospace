import { KIND_COLORS, LAVA_COLORS, TURRET_COLORS } from '../build-order.constants.ts';
import type { CSSProperties } from 'react';
import type { TimelineItemShape } from './timeline.types.ts';

export const ERROR_COLOR = '#FF6B6B';
// Text on an ERROR_COLOR fill: 7:1 contrast, white would give 2.8:1.
export const ON_ERROR_COLOR = '#0b0b10';

// Same recipes as apercu.html (.bar.k-bld, .k-unit, .k-res, .k-hero): the shape tells the type, never the color alone.
export const BAR_STYLES: Record<Exclude<TimelineItemShape, 'mercenary' | 'setup-hero' | 'misc'>, CSSProperties> = {
  building: {
    background: KIND_COLORS.building,
    clipPath: 'polygon(6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px)',
    color: '#0b0b10',
  },
  unit: { background: KIND_COLORS.unit, borderRadius: 3, boxShadow: 'inset -1px 0 0 rgba(0,0,0,.45)', color: '#0b0b10' },
  research: {
    background: `repeating-linear-gradient(135deg, color-mix(in srgb, ${KIND_COLORS.research} 30%, transparent) 0 3px, color-mix(in srgb, ${KIND_COLORS.research} 12%, transparent) 3px 7px)`,
    border: `1.5px solid ${KIND_COLORS.research}`,
    borderRadius: 2,
    color: `color-mix(in srgb, ${KIND_COLORS.research} 22%, #fff)`,
  },
  hero: {
    background: `linear-gradient(180deg, #ffe28a, ${KIND_COLORS.hero})`,
    borderRadius: 10,
    boxShadow: `inset 0 0 0 2px rgba(0,0,0,.35), 0 0 0 1px ${KIND_COLORS.hero}`,
    color: '#0b0b10',
  },
};

// Xol molten form (Mazar 2026-11-21): its unit turned to lava, glowing. The unit it made molten keeps its color, outlined
// in lava.
export const MOLTEN_FORM_STYLE: CSSProperties = {
  ...BAR_STYLES.unit,
  background: `linear-gradient(180deg, ${LAVA_COLORS.glow} 0%, #FF7A1A 45%, ${KIND_COLORS.molten} 100%)`,
  boxShadow: `0 0 6px 1px color-mix(in srgb, ${KIND_COLORS.molten} 80%, transparent), inset 0 0 0 1px #FFD98A`,
  color: LAVA_COLORS.dark,
};

export const MOLTEN_UNIT_STYLE: CSSProperties = {
  ...BAR_STYLES.unit,
  boxShadow: `inset 0 0 0 2px ${KIND_COLORS.molten}, 0 0 5px color-mix(in srgb, ${KIND_COLORS.molten} 70%, transparent)`,
};

// Production charge of a Xol producer (Mazar 2026-11-21): a small blue notch, on its lane and in the legend.
export const CHARGE_MARK_STYLE = {
  width: 9,
  height: 6,
  background: KIND_COLORS.charge,
  clipPath: 'polygon(0 0, 100% 0, 50% 100%)',
} as const satisfies CSSProperties;

// Energy of a Molten Core coming back (Mazar 2026-11-21): a small lava triangle, on its lane and in the legend.
export const ENERGY_MARK_STYLE = {
  width: 10,
  height: 7,
  background: `linear-gradient(0deg, ${KIND_COLORS.molten}, ${LAVA_COLORS.glow})`,
  clipPath: 'polygon(50% 0, 100% 100%, 0 100%)',
} as const satisfies CSSProperties;

// Molten Core (Mazar 2026-12-02): building shape, pale lava.
export const MOLTEN_SITE_STYLE: CSSProperties = { ...BAR_STYLES.building, background: LAVA_COLORS.pale };

// Terror Tank, Dreadnought (Mazar 2026-12-02): building shape, ice blue of the turrets, like the Molten Cores in pale lava.
export const WAR_MACHINE_STYLE: CSSProperties = { ...BAR_STYLES.building, background: TURRET_COLORS.machine };

// A turret on its unit (Mazar 2026-12-02): a mid blue chip outlined in ice blue, glowing like the turret icons of the data.
export const TURRET_STYLE: CSSProperties = {
  background: TURRET_COLORS.turret,
  border: `1.5px solid ${TURRET_COLORS.turretEdge}`,
  borderRadius: 3,
  boxShadow: `0 0 4px color-mix(in srgb, ${TURRET_COLORS.turretEdge} 55%, transparent)`,
  color: TURRET_COLORS.turretText,
};

export const MERCENARY_BUILDING_STYLE: CSSProperties = { ...BAR_STYLES.building, background: KIND_COLORS.mercenary };

// Building where research is done: building shape, research color.
export const RESEARCH_BUILDING_STYLE: CSSProperties = { ...BAR_STYLES.building, background: KIND_COLORS.research };

// A step in error (Kieirra 2026-11-19): its shape filled with solid red, a bordered shape keeps a red border.
export const toErrorFillStyle = (shapeStyle: CSSProperties) => ({
  ...shapeStyle,
  background: ERROR_COLOR,
  color: ON_ERROR_COLOR,
  ...(shapeStyle.border === undefined ? {} : { border: `1.5px solid ${ERROR_COLOR}` }),
});

// A point mark in error (Kieirra 2026-11-19): its diamond and label on a solid red fill, the diamond still at its time.
export const POINT_ERROR_FILL_STYLE: CSSProperties = { background: ERROR_COLOR, color: ON_ERROR_COLOR, paddingRight: 4, borderRadius: 2 };

// Highlight shared by the timeline marks (brightness +45 %).
export const toHighlightStyle = (isHighlighted: boolean): CSSProperties => ({
  filter: isHighlighted ? 'brightness(1.45)' : undefined,
  zIndex: isHighlighted ? 4 : 2,
});

// Selected step in the editor: each of its marks outlined in white.
export const toSelectedStyle = (isSelected: boolean): CSSProperties =>
  isSelected ? { outline: '2px solid #fff', outlineOffset: 1, filter: 'brightness(1.45)', zIndex: 4 } : {};
