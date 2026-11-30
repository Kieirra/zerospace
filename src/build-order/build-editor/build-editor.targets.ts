import { toAllSteps, withOptional } from './build-editor.helpers.ts';
import type { Build, BuildCatalog, QueuedStep, TimedStep } from '../build-order.types.ts';

type Steps = Pick<Build, 'timed' | 'queued'>;

// Steps prioritized with ★ (US-010, lot 8), in their order: rank first (Kieirra 2026-11-30), a tie (a duplicated step)
// in the order of the build, timed steps then queued ones. A removed step leaves the order with its rank.
export const toTargetUids = (build: Steps) =>
  toAllSteps(build)
    .map((step, index) => ({ step, index }))
    .filter(({ step }) => step.targetRank !== undefined)
    .sort((a, b) => (a.step.targetRank ?? 0) - (b.step.targetRank ?? 0) || a.index - b.index)
    .map(({ step }) => step.uid);

// A new ★ goes last.
export const toNextTargetRank = (build: Steps) => Math.max(0, ...toAllSteps(build).map(({ targetRank }) => targetRank ?? 0)) + 1;

// Prioritize ★ (in the order of `uids`, after the ones there are) or Unprioritize ★; the same build when nothing changes.
export const setTargets = (build: Build, uids: string[], isTarget: boolean): Build => {
  const next = toNextTargetRank(build);
  const ranks = new Map(
    isTarget
      ? uids
          .filter((uid) => toAllSteps(build).some((step) => step.uid === uid && step.targetRank === undefined))
          .map((uid, index) => [uid, next + index])
      : uids.map((uid) => [uid, undefined]),
  );
  return withRanks(build, ranks);
};

// The ★ in the order of `uids` (the priorities card): ranks 1, 2, 3…; the same build when the order stays.
export const orderTargets = (build: Build, uids: string[]): Build => {
  const current = toTargetUids(build);
  if (uids.length !== current.length || uids.every((uid, index) => uid === current[index])) return build;
  return withRanks(build, new Map(uids.map((uid, index) => [uid, index + 1])));
};

// 'Exalted', or 'Exalted #3' when the build prioritizes several of them: the 3rd Exalted of the build.
export const toTargetLabels = (build: Steps, catalog: BuildCatalog) => {
  const uids = toTargetUids(build);
  const steps = toAllSteps(build);
  const entityOf = (uid: string) => steps.find((step) => step.uid === uid)?.entityId ?? '';
  return uids.map((uid) => {
    const entityId = entityOf(uid);
    const name = catalog.get(entityId)?.name ?? entityId;
    const isShared = uids.filter((other) => entityOf(other) === entityId).length > 1;
    const rank = steps.filter((step) => step.entityId === entityId).findIndex((step) => step.uid === uid) + 1;
    return { uid, label: isShared ? `${name} #${rank}` : name };
  });
};

const withRanks = (build: Build, ranks: ReadonlyMap<string, number | undefined>): Build => {
  const rank = <S extends TimedStep | QueuedStep>(step: S): S =>
    ranks.has(step.uid) ? withOptional(step, 'targetRank', ranks.get(step.uid)) : step;
  const timed = build.timed.map(rank);
  const queued = build.queued.map(rank);
  const isSame = timed.every((step, index) => step === build.timed[index]) && queued.every((step, index) => step === build.queued[index]);
  return isSame ? build : { ...build, timed, queued };
};
