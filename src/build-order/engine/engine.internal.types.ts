import type { BuildEntity, HexiteBaseEconomy, ProductionChargesBoost, SpawnTrigger, TargetMultiplier } from '../build-order.types.ts';
import type { StepKind } from '../build-order.helpers.ts';
import type { StartRank } from '../rules/rules.data.ts';
import type { Diagnostic, Resource, SetupHero, WaitReason } from './engine.types.ts';

// Internal state: times in ticks.

// Production: units, harvesters, Altar heroes, recruits. Research: researches and transformations. One order at a
// time on each, both at once on the same building (Kieirra 2026-11-19).
export type Thread = 'production' | 'research';

export interface PlannedStep {
  // Position in the plans: the timed steps, then the queued ones.
  index: number;
  uid: string;
  kind: StepKind;
  entity?: BuildEntity;
  isIgnored: boolean;
  // Timed step: click tick. Queued step: not released before this tick.
  atTick?: number;
  // Lane the step is pinned on (BASE_UID or a building uid); undefined = Auto.
  producerUid?: string;
  // Unit made again on its building until every step outside the loops is done (D6).
  repeat: boolean;
  // Molten form linked to a unit step (Mazar 2026-12-02): it marks a unit of that step only.
  unitUid?: string;
  // Replicate copy of a molten unit (Mazar 2026-12-02).
  copyMolten?: true;
  rank: StartRank;
  // Index in `timed` or in `queued`: breaks the ties of the start priority.
  tie: number;
  // Requirement groups kept for the start, each met by one of its ids (toRequirementGroups): the ids absent from the
  // build are dropped.
  requires: string[][];
  // Ids an instance must have to take the order; empty = outside any thread (shown on the base lane).
  producerIds: string[];
  thread?: Thread;
  createsInstance: boolean;
  // Talent or event (US-008): applied by the effect schedule at its time, never an order.
  isEffect: boolean;
  // Hero built twice: uid of the first one, whose start the message gives.
  firstUid?: string;
  diagnostics: Diagnostic[];
}

export interface HexiteMine {
  economy: HexiteBaseEconomy;
  workers: number;
  nextWorkerTick: number;
  pitRemaining: number;
}

export interface InstanceState {
  // BASE_UID or the uid of the building step.
  uid: string;
  originalEntityId: string;
  entityId: string;
  // Its own id and the ids of its completed transformations.
  ids: Set<string>;
  isStarting: boolean;
  startTick: number;
  readyTick: number;
  isComplete: boolean;
  productionOrder: OrderState | null;
  researchOrder: OrderState | null;
  hasTransformation: boolean;
  // Turrets started on it, and how many its unit takes (Terror Tank, Dreadnought); 0 for any other building.
  turretCount: number;
  maxTurrets: number;
  // Building with an energy reserve (Molten Core): its starting energy when its construction ends, less what was spent
  // since, plus its recharge (`energyRegen` a second, Mazar 2026-12-02), up to `energyMax`.
  energy?: number;
  energyMax?: number;
  energyRegen?: number;
  // Next gain of energy while below its max.
  energyNextTick?: number;
  // Each spend and each gain of that energy: its tick and the energy after it.
  energyPoints?: { tick: number; left: number }[];
  mine?: HexiteMine;
  stacks?: StackState;
}

export interface StackState {
  count: number;
  max: number;
  // null: unknown recharge, a recruit beyond the stacks does not wait.
  rechargeTicks: number | null;
  nextTick?: number;
  isKnown: boolean;
  points: { tick: number; count: number }[];
}

export interface HeroSlots {
  setup: SetupHero | null;
  maxSlots: number;
}

export interface OrderState {
  plan: PlannedStep;
  entity: BuildEntity;
  // 0 for the step itself, then 1, 2… for the copies of its loop.
  occurrence: number;
  clickTick?: number;
  startTick?: number;
  endTick?: number;
  isDone: boolean;
  // Queued orders: released into a production thread.
  isReleased: boolean;
  producer?: InstanceState;
  created?: InstanceState;
  // Ticks between click and start, by reason.
  waits: Partial<Record<WaitReason, number>>;
  lastWait?: WaitReason;
  // Recruit launched without a stack left (unknown recharge).
  isBeyondStacks?: boolean;
  // Why it waits, given by the last full start pass.
  waitReason?: WaitReason;
  // Tick since which it waits for `lastWait`: those ticks are not in `waits` yet.
  waitSince?: number;
  // Merge: the units it took at its start (US-009). Molten form: the unit it marked.
  inputs?: ArmyUnit[];
  // Merge, molten form or Replicate copy, once started: the lane it shows on, it has no producer.
  laneId?: string;
  // Molten form, once started: the lane of the Molten Core it was done in (Mazar 2026-11-21).
  siteLaneId?: string;
  // Replicate copy, once started: its top bar energy, doubled on a molten unit.
  energy?: number;
  // Replicate copy: whether its unit was molten when the copy started, the form it is paid for and comes out as, even
  // if the unit turns molten during the copy (Mazar 2026-12-02).
  copiedMoltenBy?: ArmyUnit['moltenBy'];
  // Optimizer chain only (US-010): the order of the previous gene; not released before that one starts.
  after?: OrderState;
}

// A unit of the army (US-009): made by an order, a merge, a copy or a talent, never lost.
export interface ArmyUnit {
  entityId: string;
  readyTick: number;
  // Lane of the order that made it (producer instance, else `order.laneId` of a merge or a copy).
  laneId: string;
  stepUid: string;
  occurrence: number;
  takenBy?: { stepUid: string; occurrence: number };
  // Molten form that marked it, or that marked the unit it is a copy of (Mazar 2026-11-21): never merged any more; a
  // copy of it costs twice the energy and is molten too.
  moltenBy?: { stepUid: string; occurrence: number };
  // End of the molten form that marked it (Mazar 2026-12-02, 3 s in the Molten Core): molten from then on; absent for a
  // copy, molten when ready.
  moltenAtTick?: number;
}

// A talent or an event of the build (US-008), applied once at `atTick` or later.
export interface ScheduledEffect {
  plan: PlannedStep;
  entity: BuildEntity;
  atTick: number;
  appliedTick?: number;
  // Reinforcements held by the supply: ticks waited.
  supplyWaitTicks: number;
  // Free units created by this step: tick and entity, for the results.
  spawns: { tick: number; entityId: string }[];
}

// What the applied effects change for the orders that start from then on.
export interface Modifiers {
  fluxIncomePercent: number;
  costs: TargetMultiplier[];
  durations: TargetMultiplier[];
  spawnOnFinish: { source: ScheduledEffect; entity: BuildEntity; trigger: SpawnTrigger }[];
  // Overclocked Production (US-009): for the producers completed from then on.
  productionCharges: ProductionChargesBoost[];
}

// Start check of an order; `reason` undefined: the order can start.
export interface StartCheck {
  reason?: 'requirement' | 'producer-busy' | 'supply' | 'stack' | 'units' | 'energy' | Resource;
  // Research or transformation: the instance whose research thread takes it.
  instance?: InstanceState;
}

export interface SimulationState {
  tick: number;
  bank: Record<Resource, number>;
  supplyUsed: number;
  instances: InstanceState[];
  instanceByUid: Map<string, InstanceState>;
  // Lane order of the building uids: the base first, then (at, index in timed).
  laneRank: Map<string, number>;
  harvesters: BuildEntity[];
  orders: OrderState[];
  ordersByUid: Map<string, OrderState>;
  // Timed orders sorted by (atTick, tie), released from `timedCursor` on.
  timedOrders: OrderState[];
  timedCursor: number;
  // Queued orders not released yet, in production order.
  queuedOrders: OrderState[];
  // Released orders not started, in start priority order.
  pending: OrderState[];
  // An order released, started or ended since the last full start pass.
  hasPendingChanged: boolean;
  // Checks before the last full start pass, and its tick.
  lastChecks: (StartCheck | undefined)[];
  lastFullPassTick: number;
  // No start check before this tick unless an order is released, started or ended.
  nextCheckTick: number;
  // Started orders not done, in plan order.
  running: OrderState[];
  // Orders outside the loops not done yet: the loops go on while there is one.
  openCount: number;
  setupHero: SetupHero | null;
  // Effects sorted by (atTick, tie); every one before `effectCursor` is applied.
  effects: ScheduledEffect[];
  effectCursor: number;
  modifiers: Modifiers;
  // Every unit made so far by entity id, by ready tick then lane order (US-009).
  army: Map<string, ArmyUnit[]>;
  // Molten forms linked to a unit step by the Molten button (Mazar 2026-12-02): until they start, the units of that step
  // are the last an Auto form or a merge takes.
  linkedMoltenOrders: OrderState[];
}
