import { MOLTEN_DURATION_SECONDS, MOLTEN_ENERGY_COSTS, MOLTEN_SITE_ID } from '../game-data/game-data.constants.ts';
import type { Entity } from '../../wiki/wiki.types.ts';
import type { BuildEntity } from '../build-order.types.ts';

// Upgrades done on a unit (Mazar 2026-11-21): the Legion turrets of the Terror Tank and the Dreadnought, the Xol molten
// forms. The data gives them as upgrades without a research building; the tool shows them on the unit.

// Unit a turret is installed on or a molten form marks (Mazar 2026-11-21): the one entity its data applies it to.
export const toUpgradedUnitId = ({ appliesTo }: Pick<BuildEntity, 'appliesTo'>) => appliesTo[0] ?? '';

// A turret of the data `turrets` of a unit made only by its own building: cost and time of the turret, lane of that
// building. A molten form: at the Molten Core, no resource but its Molten Core energy, it marks its unit.
export const toUnitUpgradeFields = (entity: BuildEntity, dataEntities: Entity[]): Partial<BuildEntity> => {
  if (entity.kind === 'building') return toMaxTurrets(entity, dataEntities);
  if (entity.kind !== 'upgrade') return {};
  const turret = findTurret(entity, dataEntities);
  if (turret) {
    return {
      category: 'turret',
      cost: { hexite: turret.cost?.hexite ?? 0, flux: turret.cost?.flux ?? 0 },
      duration: turret.buildTime ?? null,
      requires: [turret.buildingId],
      appliesTo: [turret.buildingId],
    };
  }
  if (!isMolten(entity, dataEntities)) return {};
  return {
    category: 'molten',
    cost: { hexite: 0, flux: 0 },
    duration: MOLTEN_DURATION_SECONDS.value ?? MOLTEN_DURATION_SECONDS.fallback ?? 0,
    requires: [MOLTEN_SITE_ID],
    moltenEnergy: MOLTEN_ENERGY_COSTS[toUpgradedUnitId(entity)],
  };
};

const findTurret = (entity: BuildEntity, dataEntities: Entity[]) => {
  for (const unit of dataEntities) {
    const turret = unit.kind === 'unit' && unit.faction === entity.sideId ? unit.turrets?.find(({ upgradeId }) => upgradeId === entity.id) : undefined;
    const buildingId = unit.producedBy?.length === 1 ? unit.producedBy[0] : undefined;
    if (turret && buildingId) return { ...turret, buildingId };
  }
  return undefined;
};

// Turrets the unit of the building takes.
const toMaxTurrets = (building: BuildEntity, dataEntities: Entity[]): Partial<BuildEntity> => {
  const unit = dataEntities.find(({ kind, producedBy }) => kind === 'unit' && producedBy?.length === 1 && producedBy[0] === building.id);
  return unit?.maxTurrets === undefined ? {} : { maxTurrets: unit.maxTurrets };
};

// An upgrade of the Molten Core's side, listed by its one unit and given no research building nor cost by the data. Only
// a tier 1 unit can be molten (Mazar 2026-11-21): the forms of the merges are left out, though in the data.
const isMolten = (entity: BuildEntity, dataEntities: Entity[]) =>
  MOLTEN_SITE_ID.startsWith(`${entity.sideId}/`) &&
  entity.appliesTo.length === 1 &&
  entity.requires.length === 0 &&
  entity.duration === null &&
  dataEntities.some(({ id, upgrades, mergedFrom }) => id === entity.appliesTo[0] && upgrades?.includes(entity.id) && mergedFrom === undefined);
