import { toSeconds } from './engine.economy.ts';
import { toStackGauge } from './engine.mercenaries.ts';
import { getLaneRank, toLaneId } from './engine.state.ts';
import type { InstanceState, SimulationState } from './engine.internal.types.ts';
import type { Lane, SimulationContext } from './engine.types.ts';

// 'Barracks #2': rank among the lanes of the same building, in lane order (Kieirra 2026-11-19).
export const toLane = (instance: InstanceState, state: SimulationState, context: SimulationContext): Lane => {
  const sameOrigin = state.instances
    .filter(({ originalEntityId }) => originalEntityId === instance.originalEntityId)
    .sort((a, b) => getLaneRank(state, a) - getLaneRank(state, b));
  const name = context.catalog.get(instance.entityId)?.name ?? instance.entityId;
  return {
    id: toLaneId(instance),
    entityId: instance.entityId,
    originalEntityId: instance.originalEntityId,
    label: sameOrigin.length > 1 ? `${name} #${sameOrigin.indexOf(instance) + 1}` : name,
    isStarting: instance.isStarting,
    startAt: toSeconds(instance.startTick),
    readyAt: toSeconds(instance.readyTick),
    idle: getIdle(instance, state).map(({ from, to }) => ({ from: toSeconds(from), to: toSeconds(to) })),
    ...(instance.stacks ? { stacks: toLaneStacks(instance, instance.stacks, context) } : {}),
    ...(instance.energy === undefined ? {} : { energy: toEnergyGauge(instance, context) }),
    ...(instance.maxTurrets > 0 ? { turrets: { count: instance.turretCount, max: instance.maxTurrets } } : {}),
  };
};

// Stacks of a mercenary building, else production charges of a faction building (Xol producers).
const toLaneStacks = (instance: InstanceState, stacks: NonNullable<InstanceState['stacks']>, context: SimulationContext) => {
  const gauge = toStackGauge(stacks);
  return context.catalog.get(instance.originalEntityId)?.category === 'mercenary-building' ? gauge : { ...gauge, isProductionCharge: true as const };
};

// Its starting energy when its construction ends, then each spend and each gain (Mazar 2026-12-02).
const toEnergyGauge = (instance: InstanceState, context: SimulationContext) => {
  const entity = context.catalog.get(instance.originalEntityId);
  const max = entity?.energyMax ?? 0;
  return {
    max,
    points: [
      { t: toSeconds(instance.readyTick), value: entity?.energyStart ?? max },
      ...(instance.energyPoints ?? []).map(({ tick, left }) => ({ t: toSeconds(tick), value: left })),
    ],
  };
};

// H9: gaps with an empty queue between the end of construction and the end of the last order.
// A mercenary building has no queue: no idle time.
const getIdle = (instance: InstanceState, state: SimulationState) => {
  if (instance.stacks) return [];
  const queued = state.orders.filter(({ producer, clickTick, plan }) => producer === instance && plan.thread === 'production' && clickTick !== undefined);
  const lastEnd = Math.max(...queued.map(({ endTick }) => endTick ?? -Infinity));
  if (!Number.isFinite(lastEnd)) return [];
  const busy = queued
    .map(({ clickTick = 0, endTick = state.tick }) => ({ from: clickTick, to: endTick }))
    .sort((a, b) => a.from - b.from);
  const idle: { from: number; to: number }[] = [];
  let cursor = instance.readyTick;
  for (const { from, to } of busy) {
    if (from > cursor) idle.push({ from: cursor, to: Math.min(from, lastEnd) });
    cursor = Math.max(cursor, to);
  }
  return idle.filter(({ from, to }) => to > from);
};
