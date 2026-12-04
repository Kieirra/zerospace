import { toStepKind } from '../build-order.helpers.ts';
import { REPLICATE_UID } from '../build-order.types.ts';
import { toUpgradedUnitId } from './catalog.unit-upgrades.ts';
import { toRequirementGroups } from '../engine/engine.analysis.ts';
import { toHarvestersPerNode } from '../engine/engine.economy.ts';
import { toBuildScope } from '../engine/engine.placement.ts';
import { getResearchLocation } from '../engine/engine.research-location.ts';
import type { Build, BuildCatalog, BuildEntity } from '../build-order.types.ts';
import type { ResolvedGameValues } from '../game-data/game-data.helpers.ts';
import type { SimulationContext } from '../engine/engine.types.ts';

export interface RequiresContext extends Pick<SimulationContext, 'catalog' | 'rules'> {
  // Research locations of the data (PO8); without them, a research is placed by its requirements alone. The starting
  // supply and the cap: without them, or when the engine does not check the supply, no supply building is added.
  values?: Pick<ResolvedGameValues, 'researchLocations' | 'startingSupply' | 'supplyCap'>;
  isSupplyChecked?: boolean;
}

// What a click on a card adds with Add requirements (US-010), in their order, the entity last: its chain, the
// harvesters and the supply buildings it needs. null when it cannot be made.
export const toRequiredSteps = (entity: BuildEntity, build: Build, context: RequiresContext) => {
  const chain = toRequiredChain(entity, toBuildScope(build, context.catalog).available, context, toFreeUnits(build, context.catalog));
  return chain && withSupplyBuildings(withFluxHarvesters([...chain, entity.id], build, context.catalog), build, context);
};

// Entity ids to add before `entity` so that it can be made (US-010), requirements first; the entity itself is not in it.
// [] when nothing is missing, null when it cannot be made (no producer known, cycle). A producer, a requirement of a
// building (one of them is enough), a building of the tier of a recruit or a research location missing: the cheapest one
// (Hexite + Flux), the first on a tie;
// a building made by a transformation comes with it. A merge takes the free units of `freeUnits` first, then the steps
// that make the others, a merge itself when its input is one (Paradox: Defiant, Synapse, Echo and their units). A molten
// form takes one unit the same way, at its Molten Core (Mazar 2026-11-21).
export const toRequiredChain = (
  entity: BuildEntity,
  available: ReadonlySet<string>,
  context: RequiresContext,
  freeUnits: ReadonlyMap<string, number> = new Map(),
) => {
  const chain: string[] = [];
  const have = new Set(available);
  const units = new Map(freeUnits);
  const visiting = new Set<string>();

  const addMissing = (target: BuildEntity): boolean => {
    if (visiting.has(target.id)) return false;
    visiting.add(target.id);
    const groups = toNeededGroups(target, context);
    const isMet =
      groups !== null &&
      groups.every((ids) => ids.some((id) => have.has(id)) || toByCost(ids, context).some(tryAdd)) &&
      toTakenInputs(target).every(takeInputs);
    visiting.delete(target.id);
    return isMet;
  };

  const takeInputs = ({ entityId, count }: { entityId: string; count: number }) => {
    while ((units.get(entityId) ?? 0) < count) {
      if (!add(entityId)) return false;
    }
    units.set(entityId, (units.get(entityId) ?? 0) - count);
    return true;
  };

  // Rolled back when it fails: a cheaper option may leave half of its own chain behind.
  const tryAdd = (id: string) => {
    const length = chain.length;
    const had = new Set(have);
    const owned = new Map(units);
    if (add(id)) return true;
    chain.length = length;
    have.clear();
    had.forEach((kept) => have.add(kept));
    units.clear();
    owned.forEach((count, kept) => units.set(kept, count));
    return false;
  };

  const add = (id: string): boolean => {
    const target = context.catalog.get(id);
    if (!target) return false;
    if (target.isVariant) {
      const transformation = findTransformation(id, context);
      return transformation !== undefined && add(transformation.id);
    }
    if (!addMissing(target)) return false;
    chain.push(id);
    have.add(id);
    if (target.transformsInto) have.add(target.transformsInto);
    if (toStepKind(target) === 'queued') units.set(id, (units.get(id) ?? 0) + target.count);
    return true;
  };

  return addMissing(entity) ? chain : null;
};

// Requires on a build without Flux income (Kieirra 2026-11-29): when the steps to add cost Flux and the build has no
// harvester of the faction yet, a node of harvesters goes before the first step that costs Flux, else that step and
// the ones after it never start.
export const withFluxHarvesters = (entityIds: string[], build: Pick<Build, 'factionId' | 'queued'>, catalog: BuildCatalog) => {
  const harvester = [...catalog.values()].find(({ category, sideId }) => category === 'harvester' && sideId === build.factionId);
  const firstFlux = entityIds.findIndex((id) => (catalog.get(id)?.cost.flux ?? 0) > 0);
  if (!harvester || firstFlux === -1 || build.queued.some(({ entityId }) => entityId === harvester.id)) return entityIds;
  const harvesters = Array<string>(toHarvestersPerNode(harvester)).fill(harvester.id);
  return [...entityIds.slice(0, firstFlux), ...harvesters, ...entityIds.slice(firstFlux)];
};

// Requires under the supply cap (Kieirra 2026-11-29): when the engine checks the supply and the setup hero, the build and
// the steps to add pass the cap, the cheapest supply building of the faction goes right before the step that passes
// it, as many as that step needs, up to the supply cap; else that step and the ones after it never start.
export const withSupplyBuildings = (entityIds: string[], build: Build, context: RequiresContext) => {
  const { catalog, values } = context;
  const startingSupply = values?.startingSupply.value ?? null;
  const supplyBuilding = toSupplyBuilding(build.factionId, catalog);
  const provided = supplyBuilding?.supplyProvided ?? 0;
  if (!context.isSupplyChecked || startingSupply === null || !supplyBuilding || provided <= 0) return entityIds;
  const maxCap = values?.supplyCap.value ?? Infinity;
  const steps = [...build.timed, ...build.queued].flatMap(({ entityId }) => catalog.get(entityId) ?? []);
  let cap = Math.min(maxCap, startingSupply + toTotal(steps, toProvidedSupply));
  let used = (build.heroId === null ? 0 : (catalog.get(build.heroId)?.supply ?? 0)) + toTotal(steps, toSupplyUse);
  const withSupply: string[] = [];
  for (const id of entityIds) {
    const entity = catalog.get(id);
    const use = entity ? toSupplyUse(entity) : 0;
    while (use > 0 && used + use > cap && cap < maxCap) {
      withSupply.push(supplyBuilding.id);
      cap = Math.min(maxCap, cap + provided);
    }
    withSupply.push(id);
    used += use;
    cap = Math.min(maxCap, cap + (entity ? toProvidedSupply(entity) : 0));
  }
  return withSupply;
};

// Tech depth (US-010): the buildings of the chain from a build that holds only the starting base, supply buildings left
// out (the Idal Conduit before the Barracks is no tech). null: the entity cannot be made.
export const toTechDepth = (entity: BuildEntity, context: RequiresContext & Pick<SimulationContext, 'startingBuildingId'>) => {
  const chain = toRequiredChain(entity, new Set(context.startingBuildingId ? [context.startingBuildingId] : []), context);
  return chain?.filter((id) => {
    const link = context.catalog.get(id);
    return link?.kind === 'building' && link.supplyProvided === undefined;
  }).length ?? null;
};

// Each group needs one of its ids. null: a unit no building is known to make.
const toNeededGroups = (entity: BuildEntity, context: RequiresContext): string[][] | null => {
  const groups: string[][] = [];
  if (toStepKind(entity) === 'queued' && entity.category !== 'merge' && entity.category !== 'molten') {
    if (entity.producedBy.length === 0) return null;
    groups.push(entity.producedBy);
  }
  groups.push(...toRequirementGroups(entity, context.rules));
  if (entity.category === 'research' || entity.category === 'transformation') {
    const location = getResearchLocation(entity, context.catalog, context.values?.researchLocations ?? {});
    if (location !== undefined) groups.push([location]);
  }
  return groups;
};

const toByCost = (ids: string[], context: RequiresContext) =>
  ids
    .filter((id) => context.catalog.has(id))
    .map((id, index) => ({ id, index, cost: toOptionCost(context.catalog.get(id), context) }))
    .sort((a, b) => a.cost - b.cost || a.index - b.index)
    .map(({ id }) => id);

const toCost = (entity?: BuildEntity) => (entity ? entity.cost.hexite + entity.cost.flux : Infinity);

// A building made by a transformation costs the building it transforms and the transformation (a Sensor Platform is a
// Supply Platform and its transformation: never cheaper than the Supply Platform).
const toOptionCost = (entity: BuildEntity | undefined, context: RequiresContext) => {
  if (!entity?.isVariant) return toCost(entity);
  const transformation = findTransformation(entity.id, context);
  return transformation ? toCost(transformation) + toCost(context.catalog.get(transformation.appliesTo[0])) : Infinity;
};

// Units of the build no merge takes, by entity id: what a merge clicked can take (a Replicate copy is one unit, a loop
// counts once).
const toFreeUnits = (build: Pick<Build, 'queued'>, catalog: BuildCatalog) => {
  const units = new Map<string, number>();
  const change = (id: string, delta: number) => units.set(id, (units.get(id) ?? 0) + delta);
  for (const { entityId, producerUid } of build.queued) {
    const entity = catalog.get(entityId);
    if (!entity) continue;
    for (const input of toTakenInputs(entity)) change(input.entityId, -input.count);
    change(entityId, producerUid === REPLICATE_UID ? 1 : entity.count);
  }
  return units;
};

// The cheapest building of the faction that gives supply and needs nothing (Supply Platform, Nourishing Pod, Idal
// Conduit, Power Core).
const toSupplyBuilding = (factionId: string, catalog: BuildCatalog) =>
  [...catalog.values()]
    .filter((entity) => entity.category === 'building' && entity.sideId === factionId && !entity.isVariant && entity.requires.length === 0)
    .filter((entity) => (entity.supplyProvided ?? 0) > 0)
    .sort((a, b) => toCost(a) - toCost(b))[0];

// Units a step takes: the recipe of a merge, the one unit of a molten form (Mazar 2026-11-21).
const toTakenInputs = (entity: BuildEntity) =>
  entity.category === 'molten' ? [{ entityId: toUpgradedUnitId(entity), count: 1 }] : (entity.mergedFrom ?? []);

// A merge or a molten form keeps the supply of what it takes.
const toSupplyUse = (entity: BuildEntity) => (entity.category === 'merge' || entity.category === 'molten' ? 0 : entity.supply);

const toProvidedSupply = (entity: BuildEntity) => entity.supplyProvided ?? 0;

const toTotal = (entities: BuildEntity[], read: (entity: BuildEntity) => number) => entities.reduce((total, entity) => total + read(entity), 0);

const findTransformation = (variantId: string, context: RequiresContext) =>
  [...context.catalog.values()].find(({ category, transformsInto }) => category === 'transformation' && transformsInto === variantId);
