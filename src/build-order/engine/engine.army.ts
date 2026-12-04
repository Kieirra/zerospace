import { toUpgradedUnitId } from '../catalog/catalog.unit-upgrades.ts';
import { LANE_ID_PREFIX } from './engine.constants.ts';
import { toSeconds } from './engine.economy.ts';
import { toLaneId } from './engine.state.ts';
import type { BuildEntity } from '../build-order.types.ts';
import type { ArmyUnit, OrderState, SimulationState } from './engine.internal.types.ts';
import type { OrderTiming } from './engine.types.ts';

// Army of the simulation (US-009): every unit made, never lost, by entity id, in the order they are ready, then lane
// order. A merge takes its inputs there, the oldest free ones first; a Replicate copy needs a free unit of its target.

// At the end of a unit order (a pack of `count` units), a merge or a copy (one unit).
export const addToArmy = (state: SimulationState, order: OrderState) => {
  const { entity, plan, occurrence, endTick = state.tick } = order;
  if (!isArmyCategory(entity)) return;
  const laneId = order.laneId ?? (order.producer ? toLaneId(order.producer) : '');
  const count = entity.category === 'unit' ? entity.count : 1;
  // The copy of a molten unit comes out molten (Mazar 2026-11-21); molten when the copy started.
  const moltenBy = order.copiedMoltenBy;
  for (let index = 0; index < count; index += 1) {
    joinArmy(state, { entityId: entity.id, readyTick: endTick, laneId, stepUid: plan.uid, occurrence, ...(moltenBy && { moltenBy }) });
  }
};

// A unit joins once ready: after the units ready before it, and after those ready at the same tick on a higher lane.
export const joinArmy = (state: SimulationState, unit: ArmyUnit) => {
  const units = state.army.get(unit.entityId) ?? [];
  const rank = toLaneRank(state, unit.laneId);
  const index = units.findIndex(({ readyTick, laneId }) => readyTick > unit.readyTick || (readyTick === unit.readyTick && toLaneRank(state, laneId) > rank));
  units.splice(index === -1 ? units.length : index, 0, unit);
  state.army.set(unit.entityId, units);
  state.hasPendingChanged = true;
};

// The first `count` free units of the entity a merge can take, the oldest first, those a linked molten form waits for
// last; fewer when there are not enough.
export const findFreeUnits = (state: SimulationState, entityId: string, count: number) =>
  withReservedLast(state, (state.army.get(entityId) ?? []).filter(isFree)).slice(0, count);

// A unit step a molten form is linked to by the Molten button (Mazar 2026-12-02) keeps its units for it: until the form
// starts, an Auto form or a merge takes them only when no other unit is free.
const withReservedLast = (state: SimulationState, units: ArmyUnit[]) => {
  const reserved = new Set(state.linkedMoltenOrders.flatMap(({ plan, startTick }) => (startTick === undefined && plan.unitUid ? [plan.unitUid] : [])));
  if (reserved.size === 0) return units;
  return [...units.filter(({ stepUid }) => !reserved.has(stepUid)), ...units.filter(({ stepUid }) => reserved.has(stepUid))];
};

// Neither taken by a merge nor molten: a molten unit is never merged (Mazar 2026-11-21).
const isFree = ({ takenBy, moltenBy }: ArmyUnit) => takenBy === undefined && moltenBy === undefined;

// A merge takes its inputs at its start, in recipe order.
export const takeUnits = (state: SimulationState, order: OrderState) => {
  const inputs = (order.entity.mergedFrom ?? []).flatMap(({ entityId, count }) => findFreeUnits(state, entityId, count));
  for (const unit of inputs) unit.takenBy = { stepUid: order.plan.uid, occurrence: order.occurrence };
  order.inputs = inputs;
  state.hasPendingChanged = true;
  return inputs;
};

// Molten once out of the Molten Core: at the end of its form (Mazar 2026-12-02), at once for a copy of a molten unit.
const isMolten = ({ moltenBy, moltenAtTick = 0 }: ArmyUnit, tick: number) => moltenBy !== undefined && moltenAtTick <= tick;

// The free unit ready the latest: what a copy needs and where it shows. A molten unit can be copied, for twice the
// energy (Mazar 2026-11-21): one not molten goes first, the cheaper; a copy set to Molten takes a molten one only.
// A unit still in the Molten Core (Mazar 2026-12-02, 3 s) is copied neither as molten nor as not molten.
export const findLastFreeUnit = (state: SimulationState, { entity, plan }: Pick<OrderState, 'entity' | 'plan'>) => {
  const units = state.army.get(entity.id) ?? [];
  const isFreeMolten = (unit: ArmyUnit) => unit.takenBy === undefined && isMolten(unit, state.tick);
  if (plan.copyMolten) return units.findLast(isFreeMolten);
  return units.findLast(isFree) ?? units.findLast(isFreeMolten);
};

// The oldest free unit not molten yet: what a molten form marks (Mazar 2026-11-21), those a linked form waits for last.
// Only a finished unit can walk into the Molten Core: the army holds finished units only. A form linked to a unit step
// (Mazar 2026-12-02) waits for a unit of that step.
const findMoltenTarget = (state: SimulationState, { entity, plan }: Pick<OrderState, 'entity' | 'plan'>) => {
  const units = (state.army.get(toUpgradedUnitId(entity)) ?? []).filter(isFree);
  if (plan.unitUid !== undefined) return units.find(({ stepUid }) => stepUid === plan.unitUid);
  return withReservedLast(state, units)[0];
};

// A molten form marks its unit at its start, when the unit walks into the Molten Core: never merged from then on, molten
// at the end of the form.
export const markMoltenUnit = (state: SimulationState, order: OrderState) => {
  const unit = findMoltenTarget(state, order);
  if (!unit) return undefined;
  unit.moltenBy = { stepUid: order.plan.uid, occurrence: order.occurrence };
  unit.moltenAtTick = order.endTick ?? state.tick;
  order.inputs = [unit];
  state.hasPendingChanged = true;
  return unit;
};

// Inputs still missing for the merge, in recipe order, with how many of them a molten form took (Mazar 2026-12-02):
// a molten unit is never merged.
export const toMissingInputs = (state: SimulationState, entity: Pick<BuildEntity, 'mergedFrom'>) =>
  (entity.mergedFrom ?? []).flatMap(({ entityId, count }) => {
    const missing = count - findFreeUnits(state, entityId, count).length;
    if (missing <= 0) return [];
    const molten = Math.min(missing, (state.army.get(entityId) ?? []).filter(({ takenBy, moltenBy }) => takenBy === undefined && moltenBy).length);
    return [{ entityId, count: missing, ...(molten > 0 && { molten }) }];
  });

// A merge has all its inputs, a copy a free unit of its target, a molten form a unit not molten yet; any other order
// needs no unit.
export const hasArmyInputs = (order: OrderState, state: SimulationState) => {
  if (order.entity.category === 'merge') return toMissingInputs(state, order.entity).length === 0;
  if (order.entity.category === 'molten') return findMoltenTarget(state, order) !== undefined;
  if (order.entity.category === 'replicate') return findLastFreeUnit(state, order) !== undefined;
  return true;
};

// What the army tells of an order: the units a merge took, the merges that took its units, the state of the inputs of a
// merge that never starts, the energy of a copy.
export const toArmyTiming = (order: OrderState, state: SimulationState): Partial<OrderTiming> => {
  const { entity, plan, occurrence } = order;
  const units = [...state.army.values()].flat();
  const made = units.filter((unit) => unit.stepUid === plan.uid && unit.occurrence === occurrence);
  const takenBy = toTakers(made, state);
  const moltenBy = toMoltenTakers(made, state);
  return {
    ...(order.inputs && { inputs: toInputs(order.inputs) }),
    ...(takenBy.length > 0 && { takenBy }),
    ...(moltenBy.length > 0 && { moltenBy }),
    ...(entity.category === 'merge' && order.startTick === undefined && { inputStatus: toInputStatus(entity, units, state) }),
    ...(entity.category === 'replicate' && { energy: order.energy ?? entity.replicateEnergy }),
  };
};

const isArmyCategory = ({ category }: BuildEntity) => category === 'unit' || category === 'merge' || category === 'replicate';

// Lane order rank of a lane id; Infinity for the Misc lane.
export const toLaneRank = (state: SimulationState, laneId: string) =>
  laneId.startsWith(LANE_ID_PREFIX) ? (state.laneRank.get(laneId.slice(LANE_ID_PREFIX.length)) ?? Infinity) : Infinity;

const toInputs = (inputs: ArmyUnit[]): NonNullable<OrderTiming['inputs']> =>
  inputs.reduce<NonNullable<OrderTiming['inputs']>>((groups, { stepUid, occurrence, laneId, readyTick }) => {
    const group = groups.find((candidate) => candidate.stepUid === stepUid && candidate.occurrence === occurrence);
    if (group) group.count += 1;
    else groups.push({ stepUid, occurrence, laneId, readyAt: toSeconds(readyTick), count: 1 });
    return groups;
  }, []);

// The merges that took some of `units`, in the order they took them, with how many each.
const toTakers = (units: ArmyUnit[], state: SimulationState) =>
  units.reduce<{ stepUid: string; startAt: number; count: number }[]>((takers, { takenBy }) => {
    if (!takenBy) return takers;
    const taker = takers.find(({ stepUid }) => stepUid === takenBy.stepUid);
    if (taker) taker.count += 1;
    else takers.push({ stepUid: takenBy.stepUid, startAt: toTakerStart(state, takenBy), count: 1 });
    return takers;
  }, []);

// The molten forms that marked some of `units`, in the order they did, with how many each.
const toMoltenTakers = (units: ArmyUnit[], state: SimulationState) =>
  toTakers(units.map(({ moltenBy, ...unit }) => ({ ...unit, takenBy: moltenBy })), state);

const toTakerStart = (state: SimulationState, { stepUid, occurrence }: NonNullable<ArmyUnit['takenBy']>) => {
  const taker = state.orders.find(({ plan, occurrence: candidate }) => plan.uid === stepUid && candidate === occurrence);
  return toSeconds(taker?.startTick ?? 0);
};

const toInputStatus = (entity: BuildEntity, units: ArmyUnit[], state: SimulationState) =>
  (entity.mergedFrom ?? []).map(({ entityId, count }) => {
    const ofInput = units.filter((unit) => unit.entityId === entityId);
    return {
      entityId,
      count,
      free: ofInput.filter(isFree).length,
      takenBy: toTakers(ofInput, state),
    };
  });
