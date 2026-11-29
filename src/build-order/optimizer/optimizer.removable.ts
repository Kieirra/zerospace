import { isBuildingCategory } from '../build-order.helpers.ts';
import { REPLICATE_UID } from '../build-order.types.ts';
import { toAllSteps } from '../build-editor/build-editor.helpers.ts';
import type { Build, BuildCatalog, BuildEntity } from '../build-order.types.ts';

// Steps Rework may remove (US-010, lot 6): a producer building the build holds more than once, never a base. Kept
// always: a building a step is pinned on, and every copy of a building a transformation of the build applies to (which
// copy it transforms is the engine's choice). The last copy left of an entity is the repair's and the operator's rule.
export const toRemovableUids = (build: Build, catalog: BuildCatalog): ReadonlySet<string> => {
  const steps = toAllSteps(build);
  const producerIds = new Set([...catalog.values()].flatMap(({ producedBy }) => producedBy));
  const pinnedUids = new Set(steps.flatMap(({ producerUid }) => (producerUid === undefined ? [] : [producerUid])));
  const transformedIds = new Set(
    steps.flatMap(({ entityId }) => {
      const entity = catalog.get(entityId);
      return entity?.category === 'transformation' ? entity.appliesTo : [];
    }),
  );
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
