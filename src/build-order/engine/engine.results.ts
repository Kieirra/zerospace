import { toUpgradedUnitId } from '../catalog/catalog.unit-upgrades.ts';
import { toArmyTiming, toMissingInputs } from './engine.army.ts';
import { MISC_LANE_ID, WAIT_REASONS } from './engine.constants.ts';
import { neverApplies, neverStarts, turretUnitFull, unknownStackRule, withHeroStart, withStep } from './engine.diagnostics.ts';
import { getSupplyCap, isSupplyChecked, toSeconds } from './engine.economy.ts';
import { getOrderCost } from './engine.effects.ts';
import { getMissingResource } from './engine.starts.ts';
import { isRecruit } from './engine.mercenaries.ts';
import { toFallbackLaneId } from './engine.merges.ts';
import { toLane } from './engine.lanes.ts';
import { toLaneId } from './engine.state.ts';
import { toFullTurretUnit, toPinnedInstance, toTurretLimit } from './engine.turrets.ts';
import type { NeverStartsCause } from './engine.diagnostics.ts';
import type { OrderState, PlannedStep, ScheduledEffect, SimulationState } from './engine.internal.types.ts';
import type {
  Diagnostic,
  HeroSummary,
  OrderTiming,
  ResourceSample,
  SimulationContext,
  SimulationResult,
  StepTiming,
} from './engine.types.ts';

export const toSample = (state: SimulationState, context: SimulationContext): ResourceSample => ({
  t: toSeconds(state.tick),
  hexite: state.bank.hexite,
  flux: state.bank.flux,
  supplyUsed: state.supplyUsed,
  supplyCap: getSupplyCap(state.instances, context),
});

export const toResult = (
  plans: PlannedStep[],
  state: SimulationState,
  context: SimulationContext,
  extras: { samples: ResourceSample[]; globalDiagnostics: Diagnostic[]; heroes: HeroSummary },
): SimulationResult => {
  const orders = [
    ...state.orders.map((order) => toOrderTiming(order, state, context)),
    ...state.effects.flatMap(toEffectOrderTimings),
    ...plans.filter(isDuplicateTalent).map(toDuplicateTalentTiming),
  ];
  const steps = plans.map((plan) => toStepTiming(plan, state, context));
  const lanes = state.instances.map((instance) => toLane(instance, state, context));
  return {
    steps,
    orders,
    lanes,
    samples: extras.samples,
    endTime: Math.max(0, ...orders.map(({ endAt }) => endAt ?? 0)),
    supply: {
      used: state.supplyUsed,
      cap: getSupplyCap(state.instances, context),
      isChecked: isSupplyChecked(context.values, context.factionEntities),
    },
    diagnostics: [...extras.globalDiagnostics, ...steps.flatMap((step) => step.diagnostics)],
    heroes: extras.heroes,
  };
};

// An order outside any thread (unknown producer or research location) shows on the base lane.
const toOrderTiming = (order: OrderState, state: SimulationState, context: SimulationContext): OrderTiming => ({
  stepUid: order.plan.uid,
  entityId: order.entity.id,
  occurrence: order.occurrence,
  laneId: toOrderLaneId(order, state, context),
  clickAt: toOptionalSeconds(order.clickTick),
  startAt: toOptionalSeconds(order.startTick),
  endAt: toOptionalSeconds(order.endTick),
  waits: toWaitSeconds(order.waits),
  ...(order.siteLaneId && { siteLaneId: order.siteLaneId }),
  ...toArmyTiming(order, state),
});

// A merge or a copy (US-009) shows on the lane it got at its start, else on the lane of its tier 1 producers.
const toOrderLaneId = (order: OrderState, state: SimulationState, context: SimulationContext) => {
  if (order.laneId !== undefined) return order.laneId;
  if (order.entity.category === 'merge' || order.entity.category === 'replicate') return toFallbackLaneId(order.entity, state, context);
  if (order.entity.category === 'molten') return toFallbackLaneId({ id: toUpgradedUnitId(order.entity) }, state, context);
  // A turret that never starts shows on its pinned unit (Mazar 2026-11-21).
  const pinned = order.entity.category === 'turret' && !order.producer ? toPinnedInstance(order, state) : undefined;
  if (pinned) return toLaneId(pinned);
  const instance = order.producer ?? order.created ?? (order.plan.thread === undefined ? state.instances.find(({ isStarting }) => isStarting) : undefined);
  return instance ? toLaneId(instance) : null;
};

// The step itself (occurrence 0): the copies of its loop are orders only.
const toStepTiming = (plan: PlannedStep, state: SimulationState, context: SimulationContext): StepTiming => {
  if (plan.isEffect || isDuplicateTalent(plan)) return toEffectStepTiming(plan, state);
  const order = state.ordersByUid.get(plan.uid);
  const timing = order ? toOrderTiming(order, state, context) : undefined;
  const isNotStarted = order !== undefined && order.startTick === undefined;
  const firstStart = plan.firstUid === undefined ? null : toOptionalSeconds(state.ordersByUid.get(plan.firstUid)?.startTick);
  const diagnostics = [
    ...plan.diagnostics.map((diagnostic) => withHeroStart(diagnostic, firstStart)),
    ...(order?.isBeyondStacks ? [unknownStackRule(context.values.mercenaryMaxStacks.value ?? 0)] : []),
    ...(order && isNotStarted ? toNotStartedDiagnostics(order, plan, state, context) : []),
  ];
  return {
    stepUid: plan.uid,
    clickAt: timing?.clickAt ?? null,
    startAt: timing?.startAt ?? null,
    endAt: isNotStarted ? null : (timing?.endAt ?? null),
    laneId: timing?.laneId ?? null,
    diagnostics: diagnostics.map((diagnostic) => withStep(diagnostic, plan.uid)),
  };
};

// A turret pinned on a unit left full tells that unit; one in Auto, every unit of the build left full.
const toNotStartedDiagnostics = (order: OrderState, plan: PlannedStep, state: SimulationState, context: SimulationContext) => {
  if (plan.diagnostics.some(({ code }) => code === 'turret-slots')) return [];
  const full = toFullTurretUnit(order, state);
  if (full) return [turretUnitFull(toLane(full, state, context).label, full.maxTurrets)];
  const limit = toTurretLimit(order, plan, state, context);
  if (limit) return [limit];
  return [neverStarts(getNeverStartsCause(order, state, context))];
};

const getNeverStartsCause = (order: OrderState, state: SimulationState, context: SimulationContext): NeverStartsCause => {
  if (order.clickTick === undefined) return { kind: isRecruit(order) ? 'stack' : 'no-producer' };
  if (order.lastWait === 'supply') {
    return { kind: 'supply', used: state.supplyUsed, cap: getSupplyCap(state.instances, context) ?? 0 };
  }
  if (order.lastWait === 'producer-busy') return { kind: 'producer' };
  if (order.lastWait === 'requirement') return { kind: 'requirement' };
  if (order.lastWait === 'stack') return { kind: 'stack' };
  if (order.lastWait === 'units') return toUnitsCause(order, state, context);
  if (order.lastWait === 'energy') return { kind: 'molten-energy' };
  const cost = getOrderCost(order.entity, state);
  const missing = getMissingResource(state.bank, cost);
  if (order.lastWait === 'reserved' || missing === undefined) return { kind: 'earlier-order' };
  return { kind: 'resource', resource: missing, amount: Math.ceil(cost[missing] - state.bank[missing]) };
};

// A merge without its inputs, by input type in recipe order; a copy without a free unit of its target (US-009).
const toUnitsCause = ({ entity, plan }: OrderState, state: SimulationState, context: SimulationContext): NeverStartsCause => {
  if (entity.category === 'molten') return { kind: 'molten-target', name: context.catalog.get(toUpgradedUnitId(entity))?.name ?? entity.name };
  return entity.category === 'replicate'
    ? { kind: 'replicate-target', name: plan.copyMolten ? `Molten ${entity.name}` : entity.name }
    : {
        kind: 'units',
        missing: toMissingInputs(state, entity).map(({ entityId, ...counts }) => ({ name: context.catalog.get(entityId)?.name ?? entityId, ...counts })),
      };
};

// A talent or an event (US-008) on the Misc lane: clicked at its time, applied at once, else never (Reinforcements).
const toEffectStepTiming = (plan: PlannedStep, state: SimulationState): StepTiming => {
  const effect = state.effects.find((candidate) => candidate.plan === plan);
  const appliedAt = toOptionalSeconds(effect?.appliedTick);
  const neverApplied = effect && appliedAt === null ? [neverApplies(effect.entity.groupSupply ?? 0)] : [];
  const diagnostics = [...plan.diagnostics, ...neverApplied];
  return {
    stepUid: plan.uid,
    clickAt: toSeconds(plan.atTick ?? 0),
    startAt: appliedAt,
    endAt: appliedAt,
    laneId: MISC_LANE_ID,
    diagnostics: diagnostics.map((diagnostic) => withStep(diagnostic, plan.uid)),
  };
};

// The mark of a talent or an event (occurrence 0), then one per free unit it made (1, 2…), all on the Misc lane. A
// Reinforcements held by the supply waits for `supply`.
const toEffectOrderTimings = ({ plan, entity, atTick, appliedTick, supplyWaitTicks, spawns }: ScheduledEffect): OrderTiming[] => {
  const appliedAt = toOptionalSeconds(appliedTick);
  const mark = { stepUid: plan.uid, laneId: MISC_LANE_ID };
  return [
    {
      ...mark,
      entityId: entity.id,
      occurrence: 0,
      clickAt: toSeconds(atTick),
      startAt: appliedAt,
      endAt: appliedAt,
      waits: toWaitSeconds(supplyWaitTicks > 0 ? { supply: supplyWaitTicks } : {}),
    },
    ...spawns.map(({ tick, entityId }, index) => {
      const at = toSeconds(tick);
      return { ...mark, entityId, occurrence: index + 1, clickAt: at, startAt: at, endAt: at, waits: {} };
    }),
  ];
};

// A talent already in the build is ignored, yet keeps its mark on the Misc lane at its time: shown with its error, removed
// with its ✕.
const isDuplicateTalent = (plan: PlannedStep) => plan.isIgnored && plan.entity?.category === 'talent';

const toDuplicateTalentTiming = ({ uid, entity, atTick }: PlannedStep): OrderTiming => ({
  stepUid: uid,
  entityId: entity?.id ?? '',
  occurrence: 0,
  laneId: MISC_LANE_ID,
  clickAt: toSeconds(atTick ?? 0),
  startAt: null,
  endAt: null,
  waits: {},
});

const toWaitSeconds = (waits: OrderState['waits']): OrderTiming['waits'] =>
  Object.fromEntries(
    WAIT_REASONS.flatMap((reason) => {
      const ticks = waits[reason];
      return ticks === undefined ? [] : [[reason, toSeconds(ticks)]];
    }),
  );

const toOptionalSeconds = (ticks?: number) => (ticks === undefined ? null : toSeconds(ticks));
