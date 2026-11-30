import { canProduce, toLaneProducers } from '../build-order.helpers.ts';
import { isRequirementMet, toRequirementGroups } from '../engine/engine.analysis.ts';
import { getMaxHarvesters } from '../engine/engine.economy.ts';
import { resolveHeroSlots } from '../engine/engine.heroes.ts';
import { toBuildScope } from '../engine/engine.placement.ts';
import { toLaneId } from '../engine/engine.state.ts';
import { simulateBuild } from '../engine/engine.ts';
import { MAX_STEPS } from '../link/link.constants.ts';
import { toTargetUids } from '../build-editor/build-editor.targets.ts';
import { MAX_ADDED_STEPS, MAX_TARGET_ADDED_STEPS } from './optimizer.constants.ts';
import { isSupplyBuilding, toGenome } from './optimizer.genome.ts';
import { DEFAULT_PRIORITIES } from './optimizer.priorities.ts';
import { toProducerCopies } from './optimizer.producers.ts';
import { toRemoval } from './optimizer.removable.ts';
import { toBaseDeadlines, toFrozenStarts } from './optimizer.score.ts';
import { toWeights } from './optimizer.weights.ts';
import type { Build, BuildEntity } from '../build-order.types.ts';
import type { SimulationContext, SimulationResult } from '../engine/engine.types.ts';
import type { GenomeBase } from './optimizer.genome.ts';
import type { PriorityId } from './optimizer.priorities.ts';
import type { ProducerCopy } from './optimizer.producers.ts';
import type { BaseDeadlines, FrozenStarts } from './optimizer.score.ts';
import type { Gene, OptimizerMode } from './optimizer.types.ts';

// What the optimizer may add (US-010).
export interface Additions {
  // MAX_ADDED_STEPS, never past MAX_STEPS; Rework with ★ targets: MAX_TARGET_ADDED_STEPS (lot 8).
  maxCount: number;
  // Added units: MAX_ADDED_STEPS at most in any case.
  maxUnitCount: number;
  // The faction harvester and the room left under its cap.
  harvester?: { entityId: string; room: number };
  // Cheapest supply building of the faction; none when the supply is not checked.
  supplyId?: string;
  // Producers of the build (bases and mercenary buildings aside), with the units each one may add: the one it makes
  // most, else every unit it can make whose requirements are in the build.
  producers: { uid: string; unitIds: string[] }[];
  // Rework (lot 9): producer buildings of the build it may copy, MAX_ADDED_PRODUCERS copies at most; none with Optimize.
  producerCopies: ProducerCopy[];
}

// Everything a search computes once on the original build.
export interface Problem extends GenomeBase {
  // Done of the original build, seconds: a candidate never ends later.
  horizon: number;
  weights: ReadonlyMap<string, number>;
  // A candidate never has a base ready later than the original build.
  baseDeadlines: BaseDeadlines;
  // A candidate never starts a frozen step later than the original build.
  frozenStarts: FrozenStarts;
  // Original genes, in the order the original simulation starts them.
  genome: Gene[];
  // Uids of the anchors in that order: a candidate never starts them in another one.
  anchorUids: string[];
  additions: Additions;
  // Steps Rework may remove; none with Optimize.
  removableUids: ReadonlySet<string>;
  // Entities among them that keep one step at least.
  keptEntityIds: ReadonlySet<string>;
  // ★ of the build in their order (lot 8): their ready times come first in the fitness, the n°1 first.
  targetUids: readonly string[];
  // Supply at the match start (setup hero included) and its cap; null when the supply is not checked.
  supply: { starting: number; heroSupply: number; cap: number } | null;
}

export const toProblem = (
  build: Build,
  context: SimulationContext,
  mode: OptimizerMode = 'optimize',
  priorities: readonly PriorityId[] = DEFAULT_PRIORITIES,
): Problem => {
  const result = simulateBuild(build, context);
  const targetUids = toTargetUids(build);
  const room = MAX_STEPS - build.timed.length - build.queued.length;
  const maxUnitCount = Math.max(0, Math.min(MAX_ADDED_STEPS, room));
  const genome = toGenome(build, result, context, mode);
  return {
    base: build,
    context,
    mode,
    horizon: result.endTime,
    weights: toWeights(context, priorities),
    baseDeadlines: toBaseDeadlines(result, context.catalog),
    frozenStarts: toFrozenStarts(result, genome.frozen),
    ...genome,
    additions: {
      maxCount: mode === 'rework' && targetUids.length > 0 ? Math.max(0, Math.min(MAX_TARGET_ADDED_STEPS, room)) : maxUnitCount,
      maxUnitCount,
      harvester: toHarvesterAddition(build, context),
      supplyId: toSupplyId(build, context),
      producers: toProducers(build, result, context),
      producerCopies: mode === 'rework' ? toProducerCopies(build, result, context) : [],
    },
    ...toRemoval(build, context, mode),
    targetUids,
    supply: toSupplyStart(build, context),
  };
};

// The harvesters of the build and the free ones of a talent (a Flux node each) count against the cap.
const toHarvesterAddition = (build: Build, context: SimulationContext) => {
  const { startingBuildingId, catalog } = context;
  const harvester = [...catalog.values()].find(
    ({ category, sideId, producedBy }) =>
      category === 'harvester' && sideId === build.factionId && startingBuildingId !== undefined && producedBy.includes(startingBuildingId),
  );
  const limit = harvester ? getMaxHarvesters(harvester, context.values) : undefined;
  if (!harvester || !limit) return undefined;
  const present = build.queued.filter(({ entityId }) => entityId === harvester.id).length;
  const reservedNodes = build.timed
    .flatMap(({ entityId }) => catalog.get(entityId)?.effects ?? [])
    .filter(({ kind }) => kind === 'spawn-harvesters').length;
  const room = limit.max - present - reservedNodes * limit.perNode;
  return room > 0 ? { entityId: harvester.id, room } : undefined;
};

const toSupplyId = (build: Build, context: SimulationContext) => {
  if (!context.isSupplyChecked) return undefined;
  const { available } = toBuildScope(build, context.catalog);
  return [...context.catalog.values()]
    .filter((entity) => isSupplyBuilding(entity) && entity.sideId === build.factionId && !entity.isVariant)
    .filter((entity) => isBuildable(entity, available, context))
    .sort((a, b) => a.cost.hexite + a.cost.flux - (b.cost.hexite + b.cost.flux))[0]?.id;
};

const toProducers = (build: Build, result: Pick<SimulationResult, 'orders'>, context: SimulationContext) => {
  const { catalog } = context;
  const { available } = toBuildScope(build, catalog);
  return toLaneProducers(build, catalog)
    .filter(({ entity }) => entity.category === 'building' && entity.economy?.kind !== 'hexite-base')
    .map((lane) => {
      const made = result.orders.filter(({ laneId, entityId }) => laneId === toLaneId(lane) && catalog.get(entityId)?.category === 'unit');
      const mostMade = toMostFrequent(made.map(({ entityId }) => entityId));
      const capable = [...catalog.values()].filter(
        (unit) =>
          unit.category === 'unit' &&
          unit.duration !== null &&
          canProduce(unit, lane.entity, lane.transformedInto) &&
          isBuildable(unit, available, context),
      );
      return { uid: lane.uid, unitIds: mostMade ? [mostMade] : capable.map(({ id }) => id) };
    })
    .filter(({ unitIds }) => unitIds.length > 0);
};

const toSupplyStart = (build: Build, context: SimulationContext): Problem['supply'] => {
  const { startingSupply, supplyCap } = context.values;
  if (!context.isSupplyChecked || startingSupply.value === null) return null;
  const heroSupply = resolveHeroSlots(build, context).setup?.supply ?? 0;
  return { starting: startingSupply.value, heroSupply, cap: supplyCap.value ?? Infinity };
};

const isBuildable = (entity: BuildEntity, available: ReadonlySet<string>, context: SimulationContext) =>
  isRequirementMet(toRequirementGroups(entity, context.rules), (id) => available.has(id));

// The first one on a tie.
const toMostFrequent = (ids: string[]) => {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()].reduce<[string, number] | undefined>((best, entry) => (best && best[1] >= entry[1] ? best : entry), undefined)?.[0];
};
