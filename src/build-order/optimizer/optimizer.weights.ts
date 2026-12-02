import { toTechDepth } from '../catalog/catalog.requires.ts';
import {
  BASE_WEIGHT,
  HARVESTER_WEIGHT,
  HIGH_TECH_DEPTH,
  PRIORITY_RANK_RATIO,
  RESEARCH_WEIGHT,
  UNIT_WEIGHT,
} from './optimizer.constants.ts';
import { DEFAULT_PRIORITIES, isDefaultPriorities } from './optimizer.priorities.ts';
import type { BuildEntity, EntityCategory } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';
import type { PriorityId } from './optimizer.priorities.ts';

// Weight of each entity of the catalog, by id (US-010): high-tech units first, then low-tech units, bases, researches
// and harvesters. Another order of the priorities (lot 8) weighs by rank instead.
export const toWeights = (context: SimulationContext, priorities: readonly PriorityId[] = DEFAULT_PRIORITIES) => {
  const techDepths = toTechDepths(context);
  const weigh = isDefaultPriorities(priorities)
    ? (entity: BuildEntity) => toWeight(entity, techDepths)
    : (entity: BuildEntity) => toRankedWeight(entity, techDepths, priorities);
  return new Map([...context.catalog.values()].map((entity) => [entity.id, weigh(entity)]));
};

// Lot 8: PRIORITY_RANK_RATIO times the weight of the category ranked below. A unit keeps its tech depth and Flux bonus
// as a factor from 1 to 2 (never up to the next rank): 20 + 10 × depth + Flux / 100 over 20 + that.
export const toRankedWeight = (entity: BuildEntity, techDepths: ReadonlyMap<string, number>, priorities: readonly PriorityId[]) => {
  const category = entity.duration === null ? undefined : toPriorityId(entity, techDepths);
  const rank = category === undefined ? -1 : priorities.indexOf(category);
  if (rank === -1) return 0;
  const weight = PRIORITY_RANK_RATIO ** (priorities.length - 1 - rank);
  if (!isUnitLike(entity)) return weight;
  const bonus = toUnitWeight(entity, techDepths) - UNIT_WEIGHT.base;
  return weight * (1 + bonus / (bonus + UNIT_WEIGHT.base));
};

// Category of an entity among the priorities; none for a building, a supply building or a Misc step.
export const toPriorityId = (entity: BuildEntity, techDepths: ReadonlyMap<string, number>): PriorityId | undefined => {
  if (entity.category === 'hero') return 'heroes';
  if (isUnitLike(entity)) return (techDepths.get(entity.id) ?? 0) >= HIGH_TECH_DEPTH ? 'high-tech' : 'low-tech';
  if (isResearchLike(entity)) return 'researches';
  if (entity.category === 'harvester') return 'harvesters';
  return entity.economy?.kind === 'hexite-base' ? 'bases' : undefined;
};

// A building or a supply building is a means: its delay is paid on the units already. A step of unknown duration never
// moves: 0.
export const toWeight = (entity: BuildEntity, techDepths: ReadonlyMap<string, number>) => {
  if (entity.duration === null) return 0;
  if (isUnitLike(entity)) return toUnitWeight(entity, techDepths);
  if (isResearchLike(entity)) return RESEARCH_WEIGHT;
  if (entity.category === 'harvester') return HARVESTER_WEIGHT;
  return entity.economy?.kind === 'hexite-base' ? BASE_WEIGHT : 0;
};

// A turret weighs as a research (Mazar 2026-12-02): a goal of the player the search never delays for free.
const isResearchLike = ({ category }: BuildEntity) => category === 'research' || category === 'transformation' || category === 'turret';

const toUnitWeight = (entity: BuildEntity, techDepths: ReadonlyMap<string, number>) => {
  const fluxBonus = Math.min(UNIT_WEIGHT.maxFluxBonus, entity.cost.flux / UNIT_WEIGHT.fluxDivisor);
  return UNIT_WEIGHT.base + UNIT_WEIGHT.perTechDepth * (techDepths.get(entity.id) ?? 0) + fluxBonus;
};

// Computed once per search: the chain of each entity from the starting base.
export const toTechDepths = (context: SimulationContext) =>
  new Map(
    [...context.catalog.values()].filter(isUnitLike).map((entity) => [entity.id, toTechDepth(entity, context) ?? 0] as const),
  );

const UNIT_CATEGORIES = new Set<EntityCategory>(['unit', 'mercenary-unit', 'merge', 'hero']);

// A unit made only by the building of its name is that building, with the supply of the unit (Terror Tank, Strider).
export const isUnitLike = (entity: BuildEntity) => UNIT_CATEGORIES.has(entity.category) || (entity.kind === 'building' && entity.supply > 0);
