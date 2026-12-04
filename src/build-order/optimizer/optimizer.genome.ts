import { isMiscCategory, toStepKind } from '../build-order.helpers.ts';
import { REPLICATE_UID } from '../build-order.types.ts';
import { createStepUids, withOptional } from '../build-editor/build-editor.helpers.ts';
import { sortTimed } from '../build-editor/build-editor.timed.ts';
import { HORIZON_SECONDS } from '../engine/engine.constants.ts';
import type { Build, BuildCatalog, BuildEntity, QueuedStep, TimedStep } from '../build-order.types.ts';
import type { FitnessRun } from '../engine/engine.fitness.ts';
import type { SimulationContext, SimulationResult } from '../engine/engine.types.ts';
import type { AddedGene, Gene, OptimizerMode } from './optimizer.types.ts';

export type OriginalStep = { kind: 'timed'; step: TimedStep } | { kind: 'queued'; step: QueuedStep };

// What the decoding needs of the original build (US-010).
export interface GenomeBase {
  base: Build;
  context: SimulationContext;
  // Rework (Kieirra 2026-11-30): a loop stays out of the chain, the player never clicks it, so it never gets a time `at`.
  mode: OptimizerMode;
  // Talents, events, Replicate copies and steps of unknown duration: never moved, kept with their time.
  frozen: Pick<Build, 'timed' | 'queued'>;
  // Steps that move, by uid.
  steps: ReadonlyMap<string, OriginalStep>;
}

export interface CandidateBuild {
  build: Build;
  // Uids of the genes, in order: the chain of `simulateForScore`.
  chainUids: string[];
}

// The steps that move, in the order the original simulation starts them (never started last); the frozen ones apart.
// The anchors keep that order, the harvesters and supply buildings are free; with Rework, every step is free.
export const toGenome = (
  build: Build,
  result: Pick<SimulationResult, 'steps'>,
  context: SimulationContext,
  mode: OptimizerMode = 'optimize',
) => {
  const startOf = new Map(result.steps.map(({ stepUid, startAt }) => [stepUid, startAt ?? Number.MAX_SAFE_INTEGER]));
  const entries: OriginalStep[] = [
    ...build.timed.map((step): OriginalStep => ({ step, kind: 'timed' })),
    ...build.queued.map((step): OriginalStep => ({ step, kind: 'queued' })),
  ];
  const movable = entries.filter(({ step }) => !isFrozenStep(step, context.catalog));
  const genome: Gene[] = movable
    .map((entry, index) => ({ entry, index, start: startOf.get(entry.step.uid) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.start - b.start || a.index - b.index)
    .map(({ entry }) => ({ kind: mode === 'rework' || isFreeStep(entry.step, context.catalog) ? 'free' : 'anchor', uid: entry.step.uid }));
  const isFrozen = (step: TimedStep | QueuedStep) => isFrozenStep(step, context.catalog);
  return {
    genome,
    anchorUids: genome.flatMap((gene) => (gene.kind === 'anchor' ? [gene.uid] : [])),
    frozen: { timed: build.timed.filter(isFrozen), queued: build.queued.filter(isFrozen) },
    steps: new Map(movable.map((entry) => [entry.step.uid, entry])),
  };
};

// Every timed step of the genes at 0 and the units without time: the chain alone gives the order, each step clicked as
// soon as the one before it starts. The added steps take new uids, in gene order, a unit pinned on an added producer
// building its uid (lot 9); a removed step is left out.
export const toCandidateBuild = (genome: Gene[], base: GenomeBase): CandidateBuild => {
  const added = genome.filter((gene) => gene.kind === 'added');
  const addedUids = createStepUids(base.base, added.length);
  const keyUids = new Map(added.flatMap((gene, index): [string, string][] => (gene.key ? [[gene.key, addedUids[index]]] : [])));
  const timed: TimedStep[] = [...base.frozen.timed];
  const queued: QueuedStep[] = [];
  const chainUids: string[] = [];
  let addedIndex = 0;
  for (const gene of genome) {
    if (isRemovedGene(gene)) continue;
    const entry =
      gene.kind === 'added' ? toAddedStep(gene, addedUids[addedIndex++], base.context, keyUids) : base.steps.get(gene.uid);
    if (!entry) continue;
    if (!(base.mode === 'rework' && entry.kind === 'queued' && entry.step.repeat)) chainUids.push(entry.step.uid);
    if (entry.kind === 'timed') timed.push({ ...entry.step, at: 0 });
    else queued.push(withOptional(entry.step, 'at', undefined));
  }
  return { build: { ...base.base, timed, queued: [...queued, ...base.frozen.queued] }, chainUids };
};

// Back to a build of the editor: each step of the chain clicked at the whole second of its chained click (a unit gets a
// time `at`, the finishing pass takes it out when it is useless), `timed` in its canonical order.
export const toExportedBuild = ({ build, chainUids }: CandidateBuild, run: Pick<FitnessRun, 'orders'>): Build => {
  const chained = new Set(chainUids);
  const clicks = new Map(run.orders.filter(({ occurrence }) => occurrence === 0).map(({ stepUid, clickAt }) => [stepUid, clickAt]));
  const toAt = (uid: string) => {
    const click = clicks.get(uid);
    return click === null || click === undefined ? undefined : Math.min(HORIZON_SECONDS, Math.ceil(click));
  };
  return {
    ...build,
    timed: sortTimed(build.timed.map((step) => (chained.has(step.uid) ? { ...step, at: toAt(step.uid) ?? step.at } : step))),
    queued: build.queued.map((step) => (chained.has(step.uid) ? withOptional(step, 'at', toAt(step.uid)) : step)),
  };
};

// Cache key of a genome: two genomes with the same key give the same build.
export const toGenomeKey = (genome: Gene[]) =>
  genome
    .map((gene) => (gene.kind === 'added' ? toAddedKey(gene) : `${isRemovedGene(gene) ? '-' : ''}${gene.uid}`))
    .join('|');

// The producer key and the loop of Rework (lot 9) only when present: the keys of Optimize stay the same.
const toAddedKey = ({ entityId, producerUid, key, repeat }: AddedGene) =>
  `+${entityId}@${producerUid ?? ''}${key ? `#${key}` : ''}${repeat ? '*' : ''}`;

// Rework (lot 9): a copy of a producer building of the build, its units pinned on its key.
export const isAddedProducer = (gene: Gene): gene is AddedGene & { key: string } => gene.kind === 'added' && gene.key !== undefined;

// The key of an added producer building ('+1'), never a uid of the build.
export const ADDED_KEY_PREFIX = '+';

export const isAddedKey = (uid: string) => uid.startsWith(ADDED_KEY_PREFIX);

// A step Rework took out of the build: still in the genome, so a mutation may bring it back.
export const isRemovedGene = (gene: Gene) => gene.kind === 'free' && gene.isRemoved === true;

// The entity and the pin of a gene; none for a removed one, out of the build. An added producer building goes by its key.
export const toGeneStep = (gene: Gene, base: Pick<GenomeBase, 'steps' | 'context'>) => {
  const step = gene.kind === 'added' ? gene : isRemovedGene(gene) ? undefined : base.steps.get(gene.uid)?.step;
  const entity: BuildEntity | undefined = step ? base.context.catalog.get(step.entityId) : undefined;
  return { entity, producerUid: step?.producerUid, uid: gene.kind === 'added' ? gene.key : gene.uid };
};

// Talents, events (Misc), Replicate copies and steps of unknown duration never move (Kieirra 2026-11-29); nor the Xol
// molten forms (Mazar 2026-12-02): each keeps the time the player chose, or stays as soon as possible.
export const isFrozenStep = (step: TimedStep | QueuedStep, catalog: BuildCatalog) => {
  if (step.producerUid === REPLICATE_UID) return true;
  const entity = catalog.get(step.entityId);
  return !entity || isMiscCategory(entity) || entity.category === 'molten' || entity.duration === null;
};

// Supply building of a faction: a building that gives supply, never a base.
export const isSupplyBuilding = (entity: BuildEntity) => entity.category === 'building' && !entity.economy && (entity.supplyProvided ?? 0) > 0;

// Harvesters and supply buildings move anywhere; every other step keeps its order (Kieirra 2026-11-29, réponse A).
const isFreeStep = (step: TimedStep | QueuedStep, catalog: BuildCatalog) => {
  const entity = catalog.get(step.entityId);
  return entity !== undefined && (entity.category === 'harvester' || isSupplyBuilding(entity));
};

const toAddedStep = (
  gene: AddedGene,
  uid: string,
  context: SimulationContext,
  keyUids: ReadonlyMap<string, string>,
): OriginalStep | undefined => {
  const entity = context.catalog.get(gene.entityId);
  if (!entity) return undefined;
  if (toStepKind(entity) === 'timed') return { step: { uid, entityId: entity.id, at: 0 }, kind: 'timed' };
  const producerUid = gene.producerUid === undefined ? undefined : (keyUids.get(gene.producerUid) ?? gene.producerUid);
  const step: QueuedStep = { uid, entityId: entity.id };
  return { step: withOptional(withOptional(step, 'producerUid', producerUid), 'repeat', gene.repeat), kind: 'queued' };
};
