import { isMoltenSiteOf } from '../build-order.helpers.ts';
import { MOLTEN_CORE_ENERGY_PULSE_SECONDS } from '../game-data/game-data.constants.ts';
import { toTicks } from './engine.economy.ts';
import { findFirstInLaneOrder } from './engine.state.ts';
import type { InstanceState, OrderState, SimulationState } from './engine.internal.types.ts';

// Energy of the Molten Cores (Mazar 2026-11-21): each one has its own reserve, its starting energy when its construction
// ends. Its recharge (Mazar 2026-12-02): `energyRegen` of the data a second (1), given 3 s at a time, up to its max; a
// full Molten Core does not recharge, so the first gain comes 3 s after the form that took it below its max. A molten
// form waits for a Molten Core with the energy for it.

const PULSE_TICKS = toTicks(MOLTEN_CORE_ENERGY_PULSE_SECONDS);

const toPulseEnergy = ({ energyRegen = 0 }: InstanceState) => energyRegen * MOLTEN_CORE_ENERGY_PULSE_SECONDS;

// Phase 1: every gain due, up to the max.
export const rechargeEnergy = (state: SimulationState) => {
  for (const instance of state.instances) {
    const { energyMax = 0 } = instance;
    while (instance.energy !== undefined && instance.energyNextTick !== undefined && instance.energyNextTick <= state.tick) {
      instance.energy = Math.min(energyMax, instance.energy + toPulseEnergy(instance));
      instance.energyPoints = [...(instance.energyPoints ?? []), { tick: instance.energyNextTick, left: instance.energy }];
      instance.energyNextTick = instance.energy < energyMax ? instance.energyNextTick + PULSE_TICKS : undefined;
    }
  }
};

// Spends the energy of a form. A Molten Core already recharging keeps its rhythm; one that was full starts it now.
export const spendEnergy = (instance: InstanceState, cost: number, tick: number) => {
  instance.energy = Math.max(0, (instance.energy ?? 0) - cost);
  instance.energyPoints = [...(instance.energyPoints ?? []), { tick, left: instance.energy }];
  if (toPulseEnergy(instance) <= 0 || instance.energyNextTick !== undefined || instance.energy >= (instance.energyMax ?? 0)) return;
  instance.energyNextTick = tick + PULSE_TICKS;
};

// The finished Molten Cores a form can be done in: the one it is pinned on, else every one.
export const toMoltenSites = (order: OrderState, state: SimulationState) => {
  const pinned = order.plan.producerUid === undefined ? undefined : state.instanceByUid.get(order.plan.producerUid);
  const candidates = order.plan.producerUid === undefined ? state.instances : pinned ? [pinned] : [];
  return candidates.filter((instance) => instance.readyTick <= state.tick && [...instance.ids].some((id) => isMoltenSiteOf(order.entity, id)));
};

// The first of them, in lane order, with the energy for the form.
export const findSiteWithEnergy = (order: OrderState, state: SimulationState) =>
  findFirstInLaneOrder(state, toMoltenSites(order, state), ({ energy = 0 }) => energy >= (order.entity.moltenEnergy ?? 0));

// A form waits for a Molten Core with the energy for it.
export const hasMoltenEnergy = (order: OrderState, state: SimulationState) =>
  order.entity.category !== 'molten' || findSiteWithEnergy(order, state) !== undefined;
