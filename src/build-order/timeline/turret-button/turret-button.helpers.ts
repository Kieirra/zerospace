import { TURRET_COLORS } from '../../build-order.constants.ts';
import type { CSSProperties } from 'react';
import type { BuildCatalog, BuildEntity } from '../../build-order.types.ts';
import type { TurretPlaces } from '../../engine/engine.types.ts';

// The turrets a Terror Tank or a Dreadnought takes, in the order of the data (Mazar 2026-12-02).
export const toTurretChoices = (catalog: BuildCatalog, unitId: string): BuildEntity[] =>
  [...catalog.values()].filter(({ category, appliesTo }) => category === 'turret' && appliesTo.includes(unitId));

// '3/4': the places taken, on the button of a Terror Tank or a Dreadnought.
export const toTurretCount = ({ count, max }: TurretPlaces) => `${count}/${max}`;

export const isTurretUnitFull = ({ count, max }: TurretPlaces) => count >= max;

// In the turret colors (Mazar 2026-12-02): at rest a dark button outlined in the turret color, like the turret icons; open,
// glowing; full, in steel, never a color of error.
export const toButtonStyle = (isFull: boolean, isOpen: boolean): CSSProperties => ({
  background: isFull ? TURRET_COLORS.full : isOpen ? TURRET_COLORS.turret : TURRET_COLORS.dark,
  border: `1.5px solid ${isFull ? TURRET_COLORS.full : TURRET_COLORS.turretEdge}`,
  borderRadius: 4,
  color: isFull ? TURRET_COLORS.dark : TURRET_COLORS.text,
  boxShadow: isFull
    ? 'none'
    : isOpen
    ? `0 0 8px 1px color-mix(in srgb, ${TURRET_COLORS.turretEdge} 70%, transparent)`
    : `0 0 4px color-mix(in srgb, ${TURRET_COLORS.turretEdge} 45%, transparent)`,
});
