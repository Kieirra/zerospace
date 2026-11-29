import { toTechDepth } from '../catalog/catalog.requires.ts';
import { BASE_WEIGHT, HARVESTER_WEIGHT, RESEARCH_WEIGHT, UNIT_WEIGHT } from './optimizer.constants.ts';
import type { BuildEntity, EntityCategory } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';

// Weight of each entity of the catalog, by id (US-010): high-tech units first, then low-tech units, bases, researches
// and harvesters.
export const toWeights = (context: SimulationContext) => {
  const techDepths = toTechDepths(context);
  return new Map([...context.catalog.values()].map((entity) => [entity.id, toWeight(entity, techDepths)]));
};

// A building or a supply building is a means: its delay is paid on the units already. A step of unknown duration never
// moves: 0.
export const toWeight = (entity: BuildEntity, techDepths: ReadonlyMap<string, number>) => {
  if (entity.duration === null) return 0;
  if (isUnitLike(entity)) {
    const fluxBonus = Math.min(UNIT_WEIGHT.maxFluxBonus, entity.cost.flux / UNIT_WEIGHT.fluxDivisor);
    return UNIT_WEIGHT.base + UNIT_WEIGHT.perTechDepth * (techDepths.get(entity.id) ?? 0) + fluxBonus;
  }
  if (entity.category === 'research' || entity.category === 'transformation') return RESEARCH_WEIGHT;
  if (entity.category === 'harvester') return HARVESTER_WEIGHT;
  return entity.economy?.kind === 'hexite-base' ? BASE_WEIGHT : 0;
};

// Computed once per search: the chain of each entity from the starting base.
export const toTechDepths = (context: SimulationContext) =>
  new Map(
    [...context.catalog.values()].filter(isUnitLike).map((entity) => [entity.id, toTechDepth(entity, context) ?? 0] as const),
  );

const UNIT_CATEGORIES = new Set<EntityCategory>(['unit', 'mercenary-unit', 'merge', 'hero']);

// A unit made only by the building of its name is that building, with the supply of the unit (Terror Tank, Strider).
export const isUnitLike = (entity: BuildEntity) => UNIT_CATEGORIES.has(entity.category) || (entity.kind === 'building' && entity.supply > 0);
