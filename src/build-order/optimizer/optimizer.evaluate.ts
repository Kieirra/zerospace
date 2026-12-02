import { toAllSteps, withOptional } from '../build-editor/build-editor.helpers.ts';
import { sortTimed } from '../build-editor/build-editor.timed.ts';
import { simulateForScore } from '../engine/engine.fitness.ts';
import { MAX_ORDER_FIXES } from './optimizer.constants.ts';
import { isSupplyBuilding, toCandidateBuild, toExportedBuild } from './optimizer.genome.ts';
import { REFUSED, compareFitness, isAnchorOrderKept, isFrozenStartKept, toAnchorInversion, toFitness } from './optimizer.score.ts';
import type { Build, BuildCatalog, TimedStep } from '../build-order.types.ts';
import type { FitnessRun } from '../engine/engine.fitness.ts';
import type { Problem } from './optimizer.problem.ts';
import type { Fitness } from './optimizer.score.ts';
import type { Gene } from './optimizer.types.ts';

// A genome is decoded by one chained simulation, then scored on the build it gives back (US-010): the score is the one
// of the build the editor would get, never of the chain.
export const evaluate = (genome: Gene[], problem: Problem): { fitness: Fitness; build?: Build } => {
  const candidate = toCandidateBuild(genome, problem);
  const chained = simulateForScore(candidate.build, problem.context, { chainUids: candidate.chainUids, cutoffSeconds: problem.horizon });
  if (!chained.isValid) return { fitness: REFUSED };
  const { build, run } = withAnchorOrder(toExportedBuild(candidate, chained), problem);
  return { fitness: toRunFitness(run, problem), build };
};

export const scoreBuild = (build: Build, problem: Problem) => toRunFitness(simulate(build, problem), problem);

// The chain holds each anchor until the one ahead of it starts, the build does not: an anchor started before that one is
// clicked at its start, MAX_ORDER_FIXES times at most. A Legion turret clicked before it starts, its Terror Tank or
// Dreadnought still built, is clicked at its start too: in the game it is ordered once its unit is out (Mazar 2026-12-02).
const withAnchorOrder = (exported: Build, problem: Problem) => {
  let build = exported;
  let run = simulate(build, problem);
  for (let fix = 0; fix < MAX_ORDER_FIXES; fix += 1) {
    const inversion = toAnchorInversion(run.orders, problem.anchorUids);
    const fixes = [
      ...(inversion ? [{ uid: inversion.uid, at: Math.ceil(inversion.notBefore) }] : []),
      ...toEarlyTurrets(run.orders, problem.context.catalog),
    ];
    if (fixes.length === 0) break;
    build = fixes.reduce((fixed, { uid, at }) => withAt(fixed, uid, at), build);
    run = simulate(build, problem);
  }
  return { build, run };
};

// Last pass of Optimize and Rework (Mazar 2026-12-02): the passes after the search (supply buildings taken out) can delay a
// Terror Tank or a Dreadnought, so its turrets are clicked at their start again, never while their unit is still built.
export const withTurretsAfterUnits = (best: { build: Build } & Fitness, problem: Problem): { build: Build } & Fitness => {
  let { build } = best;
  for (let fix = 0; fix < MAX_ORDER_FIXES; fix += 1) {
    const early = toEarlyTurrets(simulate(build, problem).orders, problem.context.catalog);
    if (early.length === 0) break;
    build = early.reduce((fixed, { uid, at }) => withAt(fixed, uid, at), build);
  }
  return build === best.build ? best : { build, ...scoreBuild(build, problem) };
};

const toEarlyTurrets = (orders: FitnessRun['orders'], catalog: BuildCatalog) =>
  orders.flatMap(({ stepUid, entityId, occurrence, clickAt, startAt }) =>
    occurrence === 0 && clickAt !== null && startAt !== null && clickAt < startAt && catalog.get(entityId)?.category === 'turret'
      ? [{ uid: stepUid, at: Math.ceil(startAt) }]
      : [],
  );

// An anchor started before the one ahead of it in the original build, or a frozen step started later, refuses the build.
const toRunFitness = (run: FitnessRun, problem: Problem) =>
  isAnchorOrderKept(run.orders, problem.anchorUids) && isFrozenStartKept(run.orders, problem.frozenStarts)
    ? toFitness(run, problem.horizon, problem.weights, problem.baseDeadlines, problem.targetUids)
    : REFUSED;

const simulate = (build: Build, problem: Problem) => simulateForScore(build, problem.context, { cutoffSeconds: problem.horizon });

const withAt = (build: Build, uid: string, at: number): Build => ({
  ...build,
  timed: sortTimed(build.timed.map((step) => (step.uid === uid ? { ...step, at } : step))),
  queued: build.queued.map((step) => (step.uid === uid ? { ...step, at } : step)),
});

// Finishing pass: the time `at` of a moved unit leaves when the build scores as well without it.
export const toFinishedBuild = (build: Build, problem: Problem): { build: Build } & Fitness => {
  let finished = build;
  let fitness = scoreBuild(build, problem);
  for (const { uid, at } of build.queued) {
    if (at === undefined || !isMoved(uid, problem)) continue;
    const candidate = { ...finished, queued: finished.queued.map((step) => (step.uid === uid ? withOptional(step, 'at', undefined) : step)) };
    const candidateFitness = scoreBuild(candidate, problem);
    if (compareFitness(candidateFitness, fitness) >= 0) {
      finished = candidate;
      fitness = candidateFitness;
    }
  }
  return { build: finished, ...fitness };
};

// Optimize and Rework (lot 9): an added supply building leaves when the build scores as well without it, the latest one first: the
// cap was never reached before the end without it. With Hexite to spare it costs the score nothing, so the search kept
// it by chance. Failing that, it leaves when the last supply building of the build of its entity clicked after it takes
// its time: the search had moved that one late and added a copy in its place.
export const withoutUselessSupply = (finished: { build: Build } & Fitness, problem: Problem): { build: Build } & Fitness => {
  const originalUids = new Set(toAllSteps(problem.base).map(({ uid }) => uid));
  const isAddedSupply = ({ uid, entityId }: TimedStep) => {
    const entity = problem.context.catalog.get(entityId);
    return !originalUids.has(uid) && entity !== undefined && isSupplyBuilding(entity);
  };
  let best = finished;
  for (const added of finished.build.timed.filter(isAddedSupply).toSorted((a, b) => b.at - a.at)) {
    const without = best.build.timed.filter(({ uid }) => uid !== added.uid);
    const later = without.findLast(({ uid, entityId, at }) => originalUids.has(uid) && entityId === added.entityId && at > added.at);
    const candidates = [without, ...(later ? [sortTimed(without.map((step) => (step === later ? { ...step, at: added.at } : step)))] : [])];
    for (const timed of candidates) {
      const build = { ...best.build, timed };
      const fitness = scoreBuild(build, problem);
      if (compareFitness(fitness, best) < 0) continue;
      best = { build, ...fitness };
      break;
    }
  }
  return best;
};

// Rework (Kieirra 2026-11-30): queuing a unit costs nothing, so its time `at` stays only for a real delay, when the
// simulation changes without it: each entity starts and ends its orders at the same times (two units of an entity may
// trade places), with the same score and ★. The buildings and researches keep their click, as soon as it is possible;
// the loops have no time already (`toCandidateBuild`, `withoutLoopTimes`).
export const withCleanClickTimes = (best: { build: Build } & Fitness, problem: Problem): { build: Build } & Fitness => {
  const reference = toOrderTimes(simulate(best.build, problem).orders);
  let { build } = best;
  // A time that leaves may free another one: again until nothing changes.
  let isChanged = true;
  while (isChanged) {
    isChanged = false;
    for (const { uid, at } of build.queued) {
      if (at === undefined || !isMoved(uid, problem)) continue;
      const candidate = { ...build, queued: build.queued.map((step) => (step.uid === uid ? withOptional(step, 'at', undefined) : step)) };
      const run = simulate(candidate, problem);
      if (toOrderTimes(run.orders) !== reference || compareFitness(toRunFitness(run, problem), best) !== 0) continue;
      build = candidate;
      isChanged = true;
    }
  }
  return { ...best, build };
};

// Rework: a loop of the best build of the Optimize search loses its time, as in `toCandidateBuild`.
export const withoutLoopTimes = (build: Build): Build => ({
  ...build,
  queued: build.queued.map((step) => (step.repeat ? withOptional(step, 'at', undefined) : step)),
});

// Start and end of every order by entity, the time `at` of no step.
const toOrderTimes = (orders: FitnessRun['orders']) =>
  orders
    .map(({ entityId, startAt, endAt }) => `${entityId}:${startAt}-${endAt}`)
    .toSorted()
    .join('|');

const isMoved = (uid: string, problem: Problem) => !problem.frozen.queued.some((step) => step.uid === uid);
