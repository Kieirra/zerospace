import { analyzeBuild } from './engine.analysis.ts';
import { collectIncome, toSeconds, toTicks } from './engine.economy.ts';
import { hasPendingEffects } from './engine.effects.ts';
import { resolveHeroSlots } from './engine.heroes.ts';
import { areAllOrdersDone } from './engine.order-lists.ts';
import { createState } from './engine.state.ts';
import { runTick } from './engine.ts';
import type { Build } from '../build-order.types.ts';
import type { OrderState, SimulationState } from './engine.internal.types.ts';
import type { SimulationContext } from './engine.types.ts';

export interface FitnessOrder {
  stepUid: string;
  entityId: string;
  occurrence: number;
  // Seconds; null: never.
  clickAt: number | null;
  startAt: number | null;
  endAt: number | null;
}

export interface FitnessRun {
  // false: a step in error, or an order never started.
  isValid: boolean;
  // Latest end of an order, a talent or an event, seconds.
  endTime: number;
  orders: FitnessOrder[];
  isSupplyChecked: boolean;
}

export interface FitnessOptions {
  // Gene order of the optimizer (US-010): each order waits for the start of the previous one.
  chainUids?: string[];
  cutoffSeconds: number;
}

// The loop of `simulateBuild` (`runTick` and the income) without samples, waits nor results, stopped once every order is
// done or at the cutoff: the optimizer runs it thousands of times. Without a chain, its times are those of `simulateBuild`.
export const simulateForScore = (build: Build, context: SimulationContext, options: FitnessOptions): FitnessRun => {
  const heroSlots = resolveHeroSlots(build, context);
  const plans = analyzeBuild(build, context, heroSlots);
  if (plans.some(({ diagnostics }) => diagnostics.some(({ severity }) => severity === 'error'))) {
    return { isValid: false, endTime: Infinity, orders: [], isSupplyChecked: context.isSupplyChecked };
  }
  const state = createState(plans, context, heroSlots.setup);
  if (options.chainUids) linkChain(state, options.chainUids);
  const cutoff = toTicks(options.cutoffSeconds);
  for (let tick = 0; tick <= cutoff; tick += 1) {
    state.tick = tick;
    runTick(state, context);
    if ((areAllOrdersDone(state) && !hasPendingEffects(state)) || tick === cutoff) break;
    collectIncome(state, context);
  }
  return toRun(state, context);
};

// Each order of the chain waits for the one before it; a step with no order (Misc) is skipped.
const linkChain = (state: SimulationState, chainUids: string[]) => {
  let previous: OrderState | undefined;
  for (const uid of chainUids) {
    const order = state.ordersByUid.get(uid);
    if (!order) continue;
    if (previous) order.after = previous;
    previous = order;
  }
};

const toRun = (state: SimulationState, context: SimulationContext): FitnessRun => {
  const orders = state.orders.map(toFitnessOrder);
  const effectEnds = state.effects.flatMap(({ appliedTick, spawns }) => [
    ...(appliedTick === undefined ? [] : [appliedTick]),
    ...spawns.map(({ tick }) => tick),
  ]);
  const endTick = Math.max(0, ...state.orders.map(({ endTick: end = 0 }) => end), ...effectEnds);
  return {
    isValid: state.orders.every(({ startTick }) => startTick !== undefined),
    endTime: toSeconds(endTick),
    orders,
    isSupplyChecked: context.isSupplyChecked,
  };
};

const toFitnessOrder = (order: OrderState): FitnessOrder => ({
  stepUid: order.plan.uid,
  entityId: order.entity.id,
  occurrence: order.occurrence,
  clickAt: order.clickTick === undefined ? null : toSeconds(order.clickTick),
  startAt: order.startTick === undefined ? null : toSeconds(order.startTick),
  endAt: order.startTick === undefined || order.endTick === undefined ? null : toSeconds(order.endTick),
});
