import { canProduce, isBuildingCategory, toLaneProducers } from '../build-order.helpers.ts';
import { BASE_UID } from '../build-order.types.ts';
import { toLaneId } from '../engine/engine.state.ts';
import { isSupplyBuilding } from './optimizer.genome.ts';
import { isUnitLike } from './optimizer.weights.ts';
import type { Build, BuildEntity } from '../build-order.types.ts';
import type { SimulationContext, SimulationResult } from '../engine/engine.types.ts';

// A producer building of the build Rework may copy (US-010, lot 9), with the units that type makes in the build.
export interface ProducerCopy {
  entityId: string;
  units: ProducerUnit[];
}

// A unit added on the copy, in the form the build gives it: a loop when the build loops that unit, else `count` units
// in a queue, as many as a building of that type makes in the build (rounded up).
export interface ProducerUnit {
  entityId: string;
  isLoop: boolean;
  count: number;
}

// A building of the build that makes one unit of the build at least, a mercenary building with its recruits included.
// Never a base, a supply building, a building that is a unit (Terror Tank) nor a transformed form: a unit only its
// transformed form makes is left out, since a copy is never transformed.
export const toProducerCopies = (
  build: Build,
  result: Pick<SimulationResult, 'orders'>,
  { catalog }: Pick<SimulationContext, 'catalog'>,
): ProducerCopy[] => {
  const lanes = toLaneProducers(build, catalog).filter(({ uid, entity }) => uid !== BASE_UID && isCopyableBuilding(entity));
  const laneOf = new Map(lanes.map((lane) => [toLaneId(lane), lane]));
  const steps = new Map(build.queued.map((step) => [step.uid, step]));
  const loopIds = new Set(build.queued.filter(({ repeat }) => repeat).map(({ entityId }) => entityId));
  const laneCounts = new Map<string, number>();
  for (const { entity } of lanes) laneCounts.set(entity.id, (laneCounts.get(entity.id) ?? 0) + 1);
  // Steps of each unit outside a loop, by producer type.
  const made = new Map<string, Map<string, number>>();
  for (const { stepUid, occurrence, laneId, entityId } of result.orders) {
    const lane = laneId === null ? undefined : laneOf.get(laneId);
    const step = steps.get(stepUid);
    const unit = catalog.get(entityId);
    if (occurrence !== 0 || !lane || !step || !unit || !isProducedUnit(unit) || !canProduce(unit, lane.entity, [])) continue;
    const units = made.get(lane.entity.id) ?? new Map<string, number>();
    units.set(unit.id, (units.get(unit.id) ?? 0) + (step.repeat ? 0 : 1));
    made.set(lane.entity.id, units);
  }
  return [...made].map(([entityId, units]) => ({
    entityId,
    units: [...units].map(([unitId, count]) => ({
      entityId: unitId,
      isLoop: loopIds.has(unitId),
      count: Math.max(1, Math.ceil(count / (laneCounts.get(entityId) ?? 1))),
    })),
  }));
};

// A building Rework may copy, whatever it makes: never a base, a supply building, a building that is a unit nor a form.
export const isCopyableBuilding = (entity: BuildEntity) =>
  isBuildingCategory(entity) &&
  entity.economy === undefined &&
  entity.duration !== null &&
  !entity.isVariant &&
  !isSupplyBuilding(entity) &&
  !isUnitLike(entity);

// A unit or a recruit a building makes: never a hero nor a harvester.
export const isProducedUnit = (entity: BuildEntity) =>
  (entity.category === 'unit' || entity.category === 'mercenary-unit') && entity.duration !== null;
