import type { BuildCatalog } from '../build-order.types.ts';
import type { FitnessOrder, FitnessRun } from '../engine/engine.fitness.ts';

// What the score reads of a run: `simulateForScore` or a `simulateBuild` result (US-010).
export interface ScoredRun extends Pick<FitnessRun, 'isValid' | 'endTime'> {
  orders: Pick<FitnessOrder, 'entityId' | 'endAt'>[];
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

// Never ready: Infinity.
const toReadyTimes = (run: Pick<ScoredRun, 'orders'>, entityId: string) =>
  run.orders
    .filter((order) => order.entityId === entityId)
    .map(({ endAt }) => endAt ?? Infinity)
    .sort((a, b) => a - b);
