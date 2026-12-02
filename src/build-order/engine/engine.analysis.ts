import { canRepeat, isBuildingCategory, isMiscCategory, toBuildingCopies, toLaneOrder } from '../build-order.helpers.ts';
import { toUpgradedUnitId } from '../catalog/catalog.unit-upgrades.ts';
import { EXCLUSIVE_GROUP_LIMITS } from '../game-data/game-data.constants.ts';
import {
  duplicateMercenaryBuilding,
  duplicateResearch,
  duplicateTalent,
  exclusiveResearch,
  harvesterCap,
  missingRequirement,
  turretSlots,
  unknownDuration,
  unknownEntity,
} from './engine.diagnostics.ts';
import { getMaxHarvesters, toTicks } from './engine.economy.ts';
import { checkHeroStep } from './engine.heroes.ts';
import { toMergeDiagnostics } from './engine.merges.ts';
import { resolvePlacement, toBuildScope, toNames } from './engine.placement.ts';
import { toStepEntity } from './engine.replicate.ts';
import type { StepKind } from '../build-order.helpers.ts';
import type { Build, BuildEntity, QueuedStep, TimedStep } from '../build-order.types.ts';
import type { GameRules, RequiresMode, StartRank } from '../rules/rules.data.ts';
import type { HeroSlots, PlannedStep } from './engine.internal.types.ts';
import type { BuildScope } from './engine.placement.ts';
import type { Diagnostic, SimulationContext } from './engine.types.ts';

// Static pass over time (Kieirra 2026-11-19): "before" means a smaller `at`, the queued steps keep their order.
// A requirement absent from the build is an error; a requirement present but late is a wait at run time.
export const analyzeBuild = (build: Build, context: SimulationContext, heroSlots: HeroSlots): PlannedStep[] => {
  const scope = toBuildScope(build, context.catalog);
  const tracker = createTracker();
  const talents = toTalents(build, context);
  const timed = new Array<PlannedStep>(build.timed.length);
  for (const step of toLaneOrder(build.timed)) {
    const index = build.timed.indexOf(step);
    timed[index] = analyzeStep(step, 'timed', index, index, { context, scope, tracker, heroSlots, talents });
  }
  const queued = build.queued.map((step, tie) =>
    analyzeStep(step, 'queued', build.timed.length + tie, tie, { context, scope, tracker, heroSlots, talents }),
  );
  return [...timed, ...queued];
};

// Groups of requirements, each met by one of its ids: `requires` read in the mode of its kind (one group when one is
// enough, one group by id when all are needed), then `requiresOneOf` (a recruit: one building of its tier, US-010).
export const toRequirementGroups = (
  entity: Pick<BuildEntity, 'kind' | 'requires' | 'requiresOneOf'>,
  rules: Pick<GameRules, 'requiresMode'>,
) => [
  ...toModeGroups(entity.requires, rules.requiresMode[entity.kind].value),
  ...(entity.requiresOneOf ?? []),
];

export const isRequirementMet = (groups: string[][], hasId: (id: string) => boolean) => groups.every((group) => group.some(hasId));

// Requirements of `requires` still missing, joined by 'or' when one is enough; null when they are met.
export const toMissingRequires = (requires: string[], mode: RequiresMode, has: (id: string) => boolean) =>
  isRequirementMet(toModeGroups(requires, mode), has)
    ? null
    : { ids: mode === 'any' ? requires : requires.filter((id) => !has(id)), conjunction: toRequiresConjunction(mode) };

// Groups of `requiresOneOf` with none of their ids.
export const toMissingOneOf = ({ requiresOneOf = [] }: Pick<BuildEntity, 'requiresOneOf'>, has: (id: string) => boolean) =>
  requiresOneOf.filter((group) => !group.some(has));

export const toRequiresConjunction = (mode: RequiresMode): 'or' | 'and' => (mode === 'any' ? 'or' : 'and');

const toModeGroups = (requires: string[], mode: RequiresMode) =>
  mode === 'any' ? (requires.length === 0 ? [] : [requires]) : requires.map((id) => [id]);

// Class of the start priority (`rules.startPriority`), read from the data. A harvester is a unit, unless the order
// gives it its own class (The Legion, Kieirra 2026-11-19).
const toStartRank = (entity: BuildEntity, startPriority: StartRank[]): StartRank => {
  if (entity.category === 'mercenary-unit') return 'mercenary-unit';
  if (entity.category === 'harvester' && startPriority.includes('harvester')) return 'harvester';
  if (entity.kind === 'building' && entity.economy?.kind === 'hexite-base') return 'base';
  if (entity.kind === 'building' && entity.supplyProvided !== undefined) return 'supply';
  if (['unit', 'harvester', 'hero', 'merge', 'replicate'].includes(entity.category)) return 'unit';
  return 'other';
};

// A loop keeps the start priority of any unit (D5); which units may loop: `canRepeat`.
const isRepeated = (step: TimedStep | QueuedStep, entity: BuildEntity, context: SimulationContext) =>
  'repeat' in step && step.repeat === true && canRepeat(entity, context.catalog);

interface Tracker {
  // Seconds of the first one, by research id; the researches of each exclusive group.
  researchAt: Map<string, number>;
  groupAt: Map<string, { name: string; at: number }[]>;
  mercenaryAt: Map<string, number[]>;
  harvesterCounts: Map<string, number>;
  // Turrets by building of their unit, and by pinned lane.
  turretCounts: Map<string, number>;
  // Paid heroes, entity id → uid of the step.
  heroUids: Map<string, string>;
  talentIds: Set<string>;
  // Flux nodes filled by the free harvesters of a talent (Lore of Flux), Harvesters per node each.
  reservedNodes: number;
  // Merges and copies by unit id (US-009), for the owner limit.
  ownedCounts: Map<string, number>;
}

interface AnalysisInput {
  context: SimulationContext;
  scope: BuildScope;
  tracker: Tracker;
  heroSlots: HeroSlots;
  // Talents of the whole build, whatever their time: the rules they change hold for the whole match.
  talents: BuildEntity[];
}

type PlanBase = Pick<PlannedStep, 'index' | 'uid' | 'kind' | 'tie' | 'atTick'>;

const createTracker = (): Tracker => ({
  researchAt: new Map(),
  groupAt: new Map(),
  mercenaryAt: new Map(),
  harvesterCounts: new Map(),
  turretCounts: new Map(),
  heroUids: new Map(),
  talentIds: new Set(),
  reservedNodes: 0,
  ownedCounts: new Map(),
});

const analyzeStep = (
  step: TimedStep | QueuedStep,
  kind: StepKind,
  index: number,
  tie: number,
  { context, scope, tracker, heroSlots, talents }: AnalysisInput,
): PlannedStep => {
  const base = { index, uid: step.uid, kind, tie, atTick: step.at === undefined ? undefined : toTicks(step.at) };
  const entity = toStepEntity(step, context);
  if (!entity) return toIgnored(base, unknownEntity());
  if (isMiscCategory(entity)) return toEffectPlan(base, entity, tracker);
  const rank = toStartRank(entity, context.rules.startPriority.value);
  const conflict = findResearchConflict(entity, tracker) ?? findMercenaryConflict(entity, context, tracker, talents);
  if (conflict) return toIgnored(base, conflict, entity, rank);
  const hero = entity.category === 'hero' ? checkHeroStep(entity, heroSlots, tracker.heroUids) : undefined;
  if (hero?.isIgnored && hero.diagnostic) return { ...toIgnored(base, hero.diagnostic, entity, rank), firstUid: hero.firstUid };
  const diagnostics: Diagnostic[] = hero?.diagnostic ? [hero.diagnostic] : [];
  if (!isHarvesterAllowed(entity, context, tracker)) return toIgnored(base, toHarvesterCap(entity, context), entity, rank);
  const turretLimit = findTurretLimit(entity, step, context, scope, tracker);
  if (turretLimit?.isIgnored && turretLimit.diagnostic) return toIgnored(base, turretLimit.diagnostic, entity, rank);
  if (turretLimit?.diagnostic) diagnostics.push(turretLimit.diagnostic);
  const requires = resolveRequires(entity, context, scope, diagnostics);
  const placement = resolvePlacement(entity, step.producerUid, context, scope, diagnostics);
  if (entity.duration === null) diagnostics.push(unknownDuration());
  diagnostics.push(...toMergeDiagnostics(entity, scope.available, context.catalog, tracker.ownedCounts.get(entity.id) ?? 0));
  // A turret beyond the places takes none: the turrets after it still find theirs.
  if (!turretLimit) recordStep(entity, step, tracker);
  return {
    ...base,
    entity,
    isIgnored: false,
    producerUid: placement.producerUid,
    repeat: isRepeated(step, entity, context),
    ...(entity.category === 'molten' && 'unitUid' in step && step.unitUid !== undefined && { unitUid: step.unitUid }),
    ...(entity.category === 'replicate' && 'copyMolten' in step && step.copyMolten && { copyMolten: true as const }),
    rank,
    requires,
    producerIds: placement.producerIds,
    thread: placement.thread,
    createsInstance: isBuildingCategory(entity),
    isEffect: false,
    diagnostics,
  };
};

// A talent or an event (US-008): planned for the effect schedule, never an order. A talent counts once; its free
// harvesters take their places under the harvester cap.
const toEffectPlan = (base: PlanBase, entity: BuildEntity, tracker: Tracker): PlannedStep => {
  if (entity.category === 'talent') {
    if (tracker.talentIds.has(entity.id)) return toIgnored(base, duplicateTalent(), entity);
    tracker.talentIds.add(entity.id);
  }
  for (const effect of entity.effects ?? []) if (effect.kind === 'spawn-harvesters') tracker.reservedNodes += 1;
  return {
    ...base,
    entity,
    isIgnored: false,
    repeat: false,
    rank: 'other',
    requires: [],
    producerIds: [],
    createsInstance: false,
    isEffect: true,
    diagnostics: [],
  };
};

const toIgnored = (
  base: PlanBase,
  diagnostic: Diagnostic,
  entity?: BuildEntity,
  rank: StartRank = 'other',
): PlannedStep => ({
  ...base,
  entity,
  isIgnored: true,
  repeat: false,
  rank,
  requires: [],
  producerIds: [],
  createsInstance: false,
  isEffect: false,
  diagnostics: [diagnostic],
});

const findResearchConflict = (entity: BuildEntity, tracker: Tracker) => {
  if (entity.category !== 'research') return undefined;
  const firstAt = tracker.researchAt.get(entity.id);
  if (firstAt !== undefined) return duplicateResearch(firstAt);
  if (!entity.exclusiveGroup) return undefined;
  const group = tracker.groupAt.get(entity.exclusiveGroup) ?? [];
  const limit = EXCLUSIVE_GROUP_LIMITS[entity.exclusiveGroup] ?? 1;
  return group.length >= limit ? exclusiveResearch(group, limit) : undefined;
};

// A talent of the build may allow more copies (Entrenched Hideouts).
const findMercenaryConflict = (entity: BuildEntity, context: SimulationContext, tracker: Tracker, talents: BuildEntity[]) => {
  if (entity.category !== 'mercenary-building') return undefined;
  const times = tracker.mercenaryAt.get(entity.id) ?? [];
  const copies = toBuildingCopies(entity.id, talents, context.rules.mercenaryBuildingCopies.value);
  return times.length < copies ? undefined : duplicateMercenaryBuilding(entity.displayName, copies, times[0]);
};

// A requirement absent from the build is reported and dropped: the step is still placed. A group with none of its ids
// in the build is dropped whole.
const resolveRequires = (entity: BuildEntity, context: SimulationContext, scope: BuildScope, diagnostics: Diagnostic[]) => {
  const mode = context.rules.requiresMode[entity.kind].value;
  const isInBuild = (id: string) => scope.available.has(id);
  const missing = toMissingRequires(entity.requires, mode, isInBuild);
  if (missing) diagnostics.push(missingRequirement(toNames(missing.ids, context.catalog), missing.conjunction));
  for (const group of toMissingOneOf(entity, isInBuild)) diagnostics.push(missingRequirement(toNames(group, context.catalog), 'or'));
  return toRequirementGroups(entity, context.rules)
    .map((group) => group.filter(isInBuild))
    .filter((group) => group.length > 0);
};

const isHarvesterAllowed = (entity: BuildEntity, context: SimulationContext, tracker: Tracker) => {
  const limit = entity.category === 'harvester' ? getMaxHarvesters(entity, context.values) : undefined;
  return !limit || (tracker.harvesterCounts.get(entity.id) ?? 0) + tracker.reservedNodes * limit.perNode < limit.max;
};

const toHarvesterCap = (entity: BuildEntity, context: SimulationContext) => {
  const limit = getMaxHarvesters(entity, context.values);
  return harvesterCap(limit?.max ?? 0, limit?.nodes ?? 0, limit?.perNode ?? 0);
};

const recordStep = (entity: BuildEntity, step: TimedStep | QueuedStep, tracker: Tracker) => {
  const at = step.at ?? 0;
  if (entity.category === 'hero') tracker.heroUids.set(entity.id, step.uid);
  if (entity.category === 'mercenary-building') tracker.mercenaryAt.set(entity.id, [...(tracker.mercenaryAt.get(entity.id) ?? []), at]);
  if (entity.category === 'harvester') tracker.harvesterCounts.set(entity.id, (tracker.harvesterCounts.get(entity.id) ?? 0) + 1);
  if (entity.category === 'turret') {
    if (step.producerUid !== undefined) tracker.turretCounts.set(step.producerUid, (tracker.turretCounts.get(step.producerUid) ?? 0) + 1);
  }
  if (entity.category === 'merge' || entity.category === 'replicate') tracker.ownedCounts.set(entity.id, (tracker.ownedCounts.get(entity.id) ?? 0) + 1);
  if (entity.category === 'research') {
    tracker.researchAt.set(entity.id, at);
    if (entity.exclusiveGroup) tracker.groupAt.set(entity.exclusiveGroup, [...(tracker.groupAt.get(entity.exclusiveGroup) ?? []), { name: entity.name, at }]);
  }
};

// A turret without any unit to take it in the build is ignored (Mazar 2026-11-21). One beyond the places of its pinned
// unit, in time order, takes none. Whether the units are full is told by the simulation (toStepTiming), whoever took
// their places, a turret in Auto or pinned: the turret stays in the build with its error and never starts, shown on the
// lane of its unit, where it can be removed.
const findTurretLimit = (
  entity: BuildEntity,
  step: TimedStep | QueuedStep,
  context: SimulationContext,
  scope: BuildScope,
  tracker: Tracker,
): { diagnostic?: Diagnostic; isIgnored: boolean } | undefined => {
  if (entity.category !== 'turret') return undefined;
  const buildingId = toUpgradedUnitId(entity);
  const building = context.catalog.get(buildingId);
  const max = building?.maxTurrets ?? 0;
  const units = scope.lanes.filter((lane) => lane.entity.id === buildingId).length;
  if (units === 0) return { diagnostic: turretSlots(building?.name ?? buildingId, units, max), isIgnored: true };
  if (step.producerUid !== undefined && (tracker.turretCounts.get(step.producerUid) ?? 0) >= max) return { isIgnored: false };
  return undefined;
};

const toTalents = (build: Build, context: SimulationContext) =>
  build.timed.flatMap(({ entityId }) => {
    const entity = context.catalog.get(entityId);
    return entity?.category === 'talent' ? [entity] : [];
  });
