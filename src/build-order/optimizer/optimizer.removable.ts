import { isBuildingCategory } from '../build-order.helpers.ts';
import { REPLICATE_UID } from '../build-order.types.ts';
import { toAllSteps } from '../build-editor/build-editor.helpers.ts';
import { toTargetUids } from '../build-editor/build-editor.targets.ts';
import { isFrozenStep, isSupplyBuilding } from './optimizer.genome.ts';
import { toTargetNeededIds } from './optimizer.targets.ts';
import type { Build, BuildCatalog, BuildEntity } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';
import type { OptimizerMode } from './optimizer.types.ts';

// Steps a search may remove, and the entities that keep one step at least among them.
export interface Removal {
  removableUids: ReadonlySet<string>;
  keptEntityIds: ReadonlySet<string>;
}

const NO_REMOVAL: Removal = { removableUids: new Set(), keptEntityIds: new Set() };

// Optimize removes nothing. Rework without ★ target: the duplicate producer buildings, one copy kept. With ★ targets
// (lot 8), also every step no target needs (`toTargetNeededIds`), its last copy included; never a target, a base, a
// Misc step, a Replicate copy, a building a step is pinned on nor a building a transformation of the build applies to.
// Nor a harvester or a supply building: the Flux and the supply the targets need, which the search adds and moves.
export const toRemoval = (build: Build, context: SimulationContext, mode: OptimizerMode): Removal => {
  if (mode !== 'rework') return NO_REMOVAL;
  const duplicates = toRemovableUids(build, context.catalog);
  const targetUids = new Set(toTargetUids(build));
  const duplicateIds = new Set(build.timed.filter(({ uid }) => duplicates.has(uid)).map(({ entityId }) => entityId));
  if (targetUids.size === 0) return { removableUids: duplicates, keptEntityIds: duplicateIds };
  const neededIds = toTargetNeededIds(build, context);
  const kept = toKeptUids(build, context.catalog);
  const unneeded = toAllSteps(build).filter(
    (step) =>
      !targetUids.has(step.uid) &&
      !neededIds.has(step.entityId) &&
      !kept.has(step.uid) &&
      !isFrozenStep(step, context.catalog) &&
      !isEconomy(context.catalog.get(step.entityId)),
  );
  return {
    removableUids: new Set([...duplicates, ...unneeded.map(({ uid }) => uid)]),
    keptEntityIds: new Set([...duplicateIds].filter((id) => neededIds.has(id))),
  };
};

const isEconomy = (entity: BuildEntity | undefined) =>
  entity === undefined || entity.economy !== undefined || entity.category === 'harvester' || isSupplyBuilding(entity);

// Buildings a step is pinned on, and every copy of a building a transformation of the build applies to.
const toKeptUids = (build: Build, catalog: BuildCatalog) => {
  const steps = toAllSteps(build);
  const pinnedUids = new Set(steps.flatMap(({ producerUid }) => (producerUid === undefined ? [] : [producerUid])));
  const transformedIds = toTransformedIds(steps, catalog);
  return new Set(steps.filter(({ uid, entityId }) => pinnedUids.has(uid) || transformedIds.has(entityId)).map(({ uid }) => uid));
};

const toTransformedIds = (steps: { entityId: string }[], catalog: BuildCatalog) =>
  new Set(
    steps.flatMap(({ entityId }) => {
      const entity = catalog.get(entityId);
      return entity?.category === 'transformation' ? entity.appliesTo : [];
    }),
  );

// Steps Rework may remove (US-010, lot 6): a producer building the build holds more than once, never a base. Kept
// always: a building a step is pinned on, and every copy of a building a transformation of the build applies to (which
// copy it transforms is the engine's choice). The last copy left of an entity is the repair's and the operator's rule.
export const toRemovableUids = (build: Build, catalog: BuildCatalog): ReadonlySet<string> => {
  const steps = toAllSteps(build);
  const producerIds = new Set([...catalog.values()].flatMap(({ producedBy }) => producedBy));
  const pinnedUids = new Set(steps.flatMap(({ producerUid }) => (producerUid === undefined ? [] : [producerUid])));
  const transformedIds = toTransformedIds(steps, catalog);
  const counts = new Map<string, number>();
  for (const { entityId } of build.timed) counts.set(entityId, (counts.get(entityId) ?? 0) + 1);
  const isRemovable = (entity: BuildEntity | undefined): entity is BuildEntity =>
    entity !== undefined &&
    isBuildingCategory(entity) &&
    !entity.economy &&
    entity.duration !== null &&
    producerIds.has(entity.id) &&
    !transformedIds.has(entity.id) &&
    (counts.get(entity.id) ?? 0) > 1;
  return new Set(
    build.timed
      .filter((step) => step.producerUid !== REPLICATE_UID && !pinnedUids.has(step.uid) && isRemovable(catalog.get(step.entityId)))
      .map(({ uid }) => uid),
  );
};
