import type { Build, BuildCatalog } from '../build-order.types.ts';
import type { FitnessOrder, FitnessRun } from '../engine/engine.fitness.ts';

// What the score reads of a run: `simulateForScore` or a `simulateBuild` result (US-010).
export interface ScoredRun extends Pick<FitnessRun, 'isValid' | 'endTime'> {
  // The step and the copy of an order: read with ★ targets only.
  orders: (Pick<FitnessOrder, 'entityId' | 'endAt'> & Partial<Pick<FitnessOrder, 'stepUid' | 'occurrence'>>)[];
}

// Ready times of the bases of the original build, by entity, earliest first.
export type BaseDeadlines = ReadonlyMap<string, readonly number[]>;

// Σ weight × (horizon − end) over the orders ready by the horizon, copies of a loop included. A run in error, with an
// order never started, that ends after the horizon or that delays a base of the original build is refused.
export const toScore = (run: ScoredRun, horizon: number, weights: ReadonlyMap<string, number>, baseDeadlines: BaseDeadlines) => {
  if (!run.isValid || run.endTime > horizon || isBaseDelayed(run, baseDeadlines)) return -Infinity;
  let score = 0;
  for (const { entityId, endAt } of run.orders) {
    if (endAt !== null && endAt <= horizon) score += (weights.get(entityId) ?? 0) * (horizon - endAt);
  }
  return score;
};

// What a search compares (US-010, lot 8): the ready times of the ★ in their order, then the score. Kept apart, never
// added into one number: exact whatever the count of ★ (Kieirra 2026-11-30).
export interface Fitness {
  score: number;
  // Seconds, the n-th ★ at n; [] without ★ and for a refused run.
  targetEnds: readonly number[];
}

export const REFUSED: Fitness = { score: -Infinity, targetEnds: [] };

// The score, and the ready time of each ★ in its order; a ★ never ready refuses the run.
export const toFitness = (
  run: ScoredRun,
  horizon: number,
  weights: ReadonlyMap<string, number>,
  baseDeadlines: BaseDeadlines,
  targetUids: readonly string[] = [],
): Fitness => {
  const score = toScore(run, horizon, weights, baseDeadlines);
  const targetEnds = score === -Infinity ? null : toTargetEnds(run, targetUids);
  return targetEnds ? { score, targetEnds } : REFUSED;
};

// Above 0 when `a` is better: lexicographic, the ★ n°1 out earlier first, then the n°2…, then the higher score. A
// refused run is below any other.
export const compareFitness = (a: Fitness, b: Fitness) => {
  if (a.score === -Infinity || b.score === -Infinity) return a.score === b.score ? 0 : a.score === -Infinity ? -1 : 1;
  for (let index = 0; index < Math.min(a.targetEnds.length, b.targetEnds.length); index += 1) {
    if (a.targetEnds[index] !== b.targetEnds[index]) return a.targetEnds[index] < b.targetEnds[index] ? 1 : -1;
  }
  return a.score === b.score ? 0 : a.score > b.score ? 1 : -1;
};

// Ready time of each ★ in its order (seconds); null when one is never ready. A ★ with no order (a talent, an event) has
// no ready time: left out.
export const toTargetEnds = (run: Pick<ScoredRun, 'orders'>, targetUids: readonly string[]) => {
  const ends = new Map<string, number | null>();
  for (const { stepUid, occurrence, endAt } of run.orders) {
    if (occurrence === 0 && stepUid !== undefined) ends.set(stepUid, endAt);
  }
  const targetEnds: number[] = [];
  for (const uid of targetUids) {
    if (!ends.has(uid)) continue;
    const end = ends.get(uid);
    if (end === null || end === undefined) return null;
    targetEnds.push(end);
  }
  return targetEnds;
};

export const toBaseDeadlines = (original: Pick<ScoredRun, 'orders'>, catalog: BuildCatalog): BaseDeadlines => {
  const deadlines = new Map<string, number[]>();
  for (const order of original.orders) {
    if (catalog.get(order.entityId)?.economy?.kind === 'hexite-base') deadlines.set(order.entityId, toReadyTimes(original, order.entityId));
  }
  return deadlines;
};

// A base is never delayed (Kieirra 2026-11-29, the builds stop before the late game): the n-th base of an entity is
// ready by the n-th ready time of the original build. Earlier is fine.
export const isBaseDelayed = (run: Pick<ScoredRun, 'orders'>, baseDeadlines: BaseDeadlines) =>
  [...baseDeadlines].some(([entityId, deadlines]) => {
    const readyTimes = toReadyTimes(run, entityId);
    return deadlines.some((deadline, index) => (readyTimes[index] ?? Infinity) > deadline);
  });

type StartedOrder = Pick<FitnessOrder, 'stepUid' | 'occurrence' | 'startAt'>;

// The anchors start in their original order (Kieirra 2026-11-29, réponse A), two of them possibly at once.
export const isAnchorOrderKept = (orders: StartedOrder[], anchorUids: readonly string[]) => toAnchorInversion(orders, anchorUids) === undefined;

// The first anchor that starts before the one ahead of it, and the start of that one (seconds).
export const toAnchorInversion = (orders: StartedOrder[], anchorUids: readonly string[]) => {
  const startOf = new Map(orders.filter(({ occurrence }) => occurrence === 0).map(({ stepUid, startAt }) => [stepUid, startAt]));
  let previous: number | undefined;
  for (const uid of anchorUids) {
    const start = startOf.get(uid);
    if (start === null || start === undefined) continue;
    if (previous !== undefined && start < previous) return { uid, notBefore: previous };
    previous = start;
  }
  return undefined;
};

// Start of each frozen step of the original build that has an order (a Replicate copy), seconds.
export type FrozenStarts = ReadonlyMap<string, number>;

export const toFrozenStarts = (original: { orders: StartedOrder[] }, frozen: Pick<Build, 'timed' | 'queued'>): FrozenStarts => {
  const uids = new Set([...frozen.timed, ...frozen.queued].map(({ uid }) => uid));
  return new Map(
    original.orders.flatMap(({ stepUid, occurrence, startAt }): [string, number][] =>
      occurrence === 0 && startAt !== null && uids.has(stepUid) ? [[stepUid, startAt]] : [],
    ),
  );
};

// A frozen step never starts later than in the original build (Kieirra 2026-11-30): a Replicate copy keeps its time, yet
// waits for its target and, with the strict reservation, behind a step short of Hexite or Flux.
export const isFrozenStartKept = (orders: StartedOrder[], frozenStarts: FrozenStarts) =>
  orders.every(({ stepUid, occurrence, startAt }) => {
    const deadline = occurrence === 0 ? frozenStarts.get(stepUid) : undefined;
    return deadline === undefined || (startAt !== null && startAt <= deadline);
  });

// Never ready: Infinity.
const toReadyTimes = (run: Pick<ScoredRun, 'orders'>, entityId: string) =>
  run.orders
    .filter((order) => order.entityId === entityId)
    .map(({ endAt }) => endAt ?? Infinity)
    .sort((a, b) => a - b);
