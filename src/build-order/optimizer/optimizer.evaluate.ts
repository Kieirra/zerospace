import { withOptional } from '../build-editor/build-editor.helpers.ts';
import { sortTimed } from '../build-editor/build-editor.timed.ts';
import { simulateForScore } from '../engine/engine.fitness.ts';
import { MAX_ORDER_FIXES } from './optimizer.constants.ts';
import { toCandidateBuild, toExportedBuild } from './optimizer.genome.ts';
import { REFUSED, compareFitness, isAnchorOrderKept, toAnchorInversion, toFitness } from './optimizer.score.ts';
import type { Build } from '../build-order.types.ts';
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
// clicked at its start, MAX_ORDER_FIXES times at most.
const withAnchorOrder = (exported: Build, problem: Problem) => {
  let build = exported;
  let run = simulate(build, problem);
  for (let fix = 0; fix < MAX_ORDER_FIXES; fix += 1) {
    const inversion = toAnchorInversion(run.orders, problem.anchorUids);
    if (!inversion) break;
    build = withAt(build, inversion.uid, Math.ceil(inversion.notBefore));
    run = simulate(build, problem);
  }
  return { build, run };
};

// An anchor started before the one ahead of it in the original build refuses the build.
const toRunFitness = (run: FitnessRun, problem: Problem) =>
  isAnchorOrderKept(run.orders, problem.anchorUids)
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

const isMoved = (uid: string, problem: Problem) => !problem.frozen.queued.some((step) => step.uid === uid);
