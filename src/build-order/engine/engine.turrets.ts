import { toUpgradedUnitId } from '../catalog/catalog.unit-upgrades.ts';
import { turretSlots } from './engine.diagnostics.ts';
import type { OrderState, PlannedStep, SimulationState } from './engine.internal.types.ts';
import type { SimulationContext } from './engine.types.ts';

// Diagnostics of a Legion turret that never starts (Mazar 2026-11-21): the units of the build left full.

// A turret in Auto that never starts while every unit of the build that takes it is out and full (Mazar 2026-11-21).
export const toTurretLimit = ({ entity }: OrderState, plan: PlannedStep, state: SimulationState, context: SimulationContext) => {
  if (entity.category !== 'turret' || plan.producerUid !== undefined) return undefined;
  const buildingId = toUpgradedUnitId(entity);
  const units = state.instances.filter(({ ids }) => ids.has(buildingId));
  const planned = state.orders.filter((order) => order.entity.id === buildingId).length;
  const max = context.catalog.get(buildingId)?.maxTurrets ?? 0;
  if (units.length === 0 || units.length < planned || units.some(({ turretCount }) => turretCount < max)) return undefined;
  return turretSlots(context.catalog.get(buildingId)?.name ?? buildingId, units.length, max);
};

// Pinned unit of a turret, when all its places are taken.
export const toFullTurretUnit = (order: OrderState, state: SimulationState) => {
  const pinned = order.entity.category === 'turret' ? toPinnedInstance(order, state) : undefined;
  return pinned && pinned.turretCount >= pinned.maxTurrets ? pinned : undefined;
};

export const toPinnedInstance = ({ plan }: OrderState, state: SimulationState) =>
  plan.producerUid === undefined ? undefined : state.instanceByUid.get(plan.producerUid);
