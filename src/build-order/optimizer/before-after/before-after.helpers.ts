import { formatClock } from '../../build-order.helpers.ts';
import { toTechDepth } from '../../catalog/catalog.requires.ts';
import { toRequirementGroups } from '../../engine/engine.analysis.ts';
import { fill } from '../hooks/use-optimizer.helpers.ts';
import { MAX_BEFORE_AFTER_ROWS, OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { isSupplyBuilding } from '../optimizer.genome.ts';
import { isCopyableBuilding, isProducedUnit } from '../optimizer.producers.ts';
import { isUnitLike } from '../optimizer.weights.ts';
import type { BuildEntity } from '../../build-order.types.ts';
import type { OrderTiming, SimulationContext, SimulationResult } from '../../engine/engine.types.ts';
import type { OptimizeOutcome } from '../optimizer.types.ts';

export type BeforeAfterSense = 'better' | 'worse';

export interface BeforeAfterRow {
  label: string;
  // m:ss, a count or counts joined by ' / ', '-' when that side has none.
  before: string;
  after: string;
  sense: BeforeAfterSense;
}

export interface BeforeAfter {
  // The button run: Optimize or Rework.
  title: string;
  // '12 moved · 1 removed · 2 added', a segment at 0 left out; '' when all are.
  counts: string;
  rows: BeforeAfterRow[];
}

export interface ComparedRun extends Pick<SimulationResult, 'endTime'> {
  // The step and the copy of an order: read for the ★ targets only.
  orders: (Pick<OrderTiming, 'entityId' | 'endAt'> & Partial<Pick<OrderTiming, 'stepUid' | 'occurrence'>>)[];
}

type ComparisonContext = Pick<SimulationContext, 'catalog' | 'rules' | 'values' | 'startingBuildingId'>;

// The build before a run and the one applied (US-010, lot 7). The n-th ready order of an entity faces the n-th one, never
// by uid: Rework moves and removes steps. Only the rows that change, by priority: Done, the copies of each production
// building (lot 9), the bases, the heroes, the Xol molten forms, the first of each unit type (deepest tech first), the counts at 1/3 and 2/3 of
// the original Done, the first of each tech building.
// The ★ come first, in their order (lot 8), one row each, never cut, counted in the cap.
export const toBeforeAfter = (
  { mode, reworked }: Pick<OptimizeOutcome, 'mode' | 'reworked'>,
  addedCount: number,
  runs: { before: ComparedRun; after: ComparedRun },
  context: ComparisonContext,
  targets: readonly BeforeAfterTarget[] = [],
): BeforeAfter => {
  const targetRows = toTargetRows(runs.before, runs.after, targets);
  return {
    title: mode === 'rework' ? OPTIMIZER_TEXTS.rework : OPTIMIZER_TEXTS.button,
    counts: toCounts(reworked?.movedUids.length ?? 0, reworked?.removedCount ?? 0, addedCount),
    rows: [...targetRows, ...toShownRows(toChangedRows(runs.before, runs.after, context), MAX_BEFORE_AFTER_ROWS - targetRows.length)],
  };
};

// A ★ of the applied build and its name ('Exalted #3', `toTargetLabels`).
export interface BeforeAfterTarget {
  uid: string;
  label: string;
}

// One row a ★, in their order, its step in both builds (a ★ is never removed): '★ Exalted #3'. Only the ones that change.
const toTargetRows = (before: ComparedRun, after: ComparedRun, targets: readonly BeforeAfterTarget[]) => {
  const endOf = (run: ComparedRun, uid: string) =>
    run.orders.find((order) => order.stepUid === uid && order.occurrence === 0)?.endAt ?? undefined;
  return targets
    .map(({ uid, label }) => toTimeRow(fill(OPTIMIZER_TEXTS.targetRow, { name: label }), endOf(before, uid), endOf(after, uid)))
    .filter((row) => row !== null);
};

const toCounts = (moved: number, removed: number, added: number) =>
  [
    { count: moved, text: OPTIMIZER_TEXTS.movedCount },
    { count: removed, text: OPTIMIZER_TEXTS.removedCount },
    { count: added, text: OPTIMIZER_TEXTS.addedCount },
  ]
    .filter(({ count }) => count > 0)
    .map(({ count, text }) => fill(text, { count }))
    .join(' · ');

// Past the cap, a row that gets worse is never cut for one that gets better (a hero delayed must show); the rows keep
// their priority order.
const toShownRows = (rows: BeforeAfterRow[], maxRows: number) => {
  if (rows.length <= maxRows) return rows;
  const worse = rows.filter(({ sense }) => sense === 'worse').slice(0, Math.max(0, maxRows));
  const better = rows.filter(({ sense }) => sense === 'better').slice(0, Math.max(0, maxRows - worse.length));
  const kept = new Set([...worse, ...better]);
  return rows.filter((row) => kept.has(row));
};

const toChangedRows = (before: ComparedRun, after: ComparedRun, context: ComparisonContext) => {
  const readyBefore = toReadyTimes(before);
  const readyAfter = toReadyTimes(after);
  const entities = [...new Set([...readyBefore.keys(), ...readyAfter.keys()])]
    .map((id) => context.catalog.get(id))
    .filter((entity) => entity !== undefined);
  const toRankRows = (entity: BuildEntity) => {
    const times = { before: readyBefore.get(entity.id) ?? [], after: readyAfter.get(entity.id) ?? [] };
    return Array.from({ length: Math.max(times.before.length, times.after.length) }, (_, rank) =>
      toTimeRow(rank === 0 ? entity.name : fill(OPTIMIZER_TEXTS.rank, { name: entity.name, rank: rank + 1 }), times.before[rank], times.after[rank]),
    );
  };
  const toFirstRow = (entity: BuildEntity) =>
    toTimeRow(fill(OPTIMIZER_TEXTS.first, { name: entity.name }), readyBefore.get(entity.id)?.[0], readyAfter.get(entity.id)?.[0]);
  const units = entities.filter((entity) => isUnitLike(entity) && entity.category !== 'hero');
  const techDepths = new Map(units.map((entity) => [entity.id, toTechDepth(entity, context) ?? 0]));
  const requiredIds = toRequiredIds(context);
  const counted = [toMostNumerous(units, readyBefore), ...entities.filter(({ category }) => category === 'harvester')];
  const markers = toMarkers(before.endTime);
  const producerIds = toProducerIds(context);
  return [
    toTimeRow(OPTIMIZER_TEXTS.doneRow, before.endTime, after.endTime),
    ...entities
      .filter((entity) => producerIds.has(entity.id) && isCopyableBuilding(entity))
      .map((entity) => toBuildingCountRow(entity, readyBefore.get(entity.id)?.length ?? 0, readyAfter.get(entity.id)?.length ?? 0)),
    ...entities.filter(({ economy }) => economy?.kind === 'hexite-base').flatMap(toRankRows),
    ...entities.filter(({ category }) => category === 'hero').flatMap(toRankRows),
    // Each molten form and each turret that changes, by its n-th ready time (Mazar 2026-12-02): frozen, a form only comes
    // earlier; a turret weighs as a research.
    ...entities.filter(({ category }) => category === 'molten' || category === 'turret').flatMap(toRankRows),
    ...units.toSorted((a, b) => (techDepths.get(b.id) ?? 0) - (techDepths.get(a.id) ?? 0)).map(toFirstRow),
    ...counted.filter((entity) => entity !== undefined).map((entity) => toCountRow(entity, markers, readyBefore, readyAfter)),
    ...entities.filter((entity) => isTechBuilding(entity, requiredIds)).map(toFirstRow),
  ].filter((row) => row !== null);
};

// Ready times of each entity, earliest first; the entities by their first ready time.
const toReadyTimes = (run: ComparedRun) => {
  const times = new Map<string, number[]>();
  const ready = run.orders.filter(({ endAt }) => endAt !== null).toSorted((a, b) => (a.endAt ?? 0) - (b.endAt ?? 0));
  for (const { entityId, endAt } of ready) times.set(entityId, [...(times.get(entityId) ?? []), endAt ?? 0]);
  return times;
};

// Changed from one whole second; a side without that order shows '-' and is the worse one.
const toTimeRow = (label: string, before?: number, after?: number): BeforeAfterRow | null => {
  const shownBefore = before === undefined ? undefined : Math.round(before);
  const shownAfter = after === undefined ? undefined : Math.round(after);
  if (shownBefore === shownAfter) return null;
  const isEarlier = shownAfter !== undefined && (shownBefore === undefined || shownAfter < shownBefore);
  return { label, before: toClockText(shownBefore), after: toClockText(shownAfter), sense: isEarlier ? 'better' : 'worse' };
};

const toClockText = (seconds?: number) => (seconds === undefined ? OPTIMIZER_TEXTS.missing : formatClock(seconds));

// Units ready at each marker; more is better, the counts summed, a tie read on the last marker.
const toCountRow = (
  entity: BuildEntity,
  markers: number[],
  readyBefore: ReadonlyMap<string, number[]>,
  readyAfter: ReadonlyMap<string, number[]>,
): BeforeAfterRow | null => {
  const countAt = (times: number[] = [], marker: number) => times.filter((time) => time <= marker).length * entity.count;
  const before = markers.map((marker) => countAt(readyBefore.get(entity.id), marker));
  const after = markers.map((marker) => countAt(readyAfter.get(entity.id), marker));
  const deltas = after.map((count, index) => count - before[index]);
  if (deltas.every((delta) => delta === 0)) return null;
  const total = deltas.reduce((sum, delta) => sum + delta, 0);
  return {
    label: fill(OPTIMIZER_TEXTS.countAt, { name: entity.name, markers: markers.map(formatClock).join(' / ') }),
    before: before.join(' / '),
    after: after.join(' / '),
    sense: (total !== 0 ? total : (deltas.at(-1) ?? 0)) > 0 ? 'better' : 'worse',
  };
};

// Copies of a production building: 'Bestiary', '×1', '×2', more is better (lot 9).
const toBuildingCountRow = (entity: BuildEntity, before: number, after: number): BeforeAfterRow | null =>
  before === after
    ? null
    : {
        label: entity.name,
        before: fill(OPTIMIZER_TEXTS.buildingCount, { count: before }),
        after: fill(OPTIMIZER_TEXTS.buildingCount, { count: after }),
        sense: after > before ? 'better' : 'worse',
      };

// Buildings that make a unit or a recruit.
const toProducerIds = ({ catalog }: ComparisonContext) =>
  new Set([...catalog.values()].filter(isProducedUnit).flatMap(({ producedBy }) => producedBy));

// 1/3 and 2/3 of the original Done, to the minute; one when both round alike, none at 0:00.
const toMarkers = (endTime: number) =>
  [...new Set([1, 2].map((third) => Math.round((endTime * third) / 3 / 60) * 60))].filter((marker) => marker > 0);

// The unit with the most ready by the end of the original build, the first one ready on a tie.
const toMostNumerous = (units: BuildEntity[], readyBefore: ReadonlyMap<string, number[]>) =>
  units
    .map((entity) => ({ entity, count: (readyBefore.get(entity.id)?.length ?? 0) * entity.count }))
    .filter(({ count }) => count > 0)
    .reduce<{ entity: BuildEntity; count: number } | undefined>((most, next) => (most && most.count >= next.count ? most : next), undefined)
    ?.entity;

// A building another entity requires; never a base, a supply building nor a building with supply (a unit).
const isTechBuilding = (entity: BuildEntity, requiredIds: ReadonlySet<string>) =>
  entity.category === 'building' && !entity.economy && !isSupplyBuilding(entity) && !isUnitLike(entity) && requiredIds.has(entity.id);

const toRequiredIds = ({ catalog, rules }: ComparisonContext) =>
  new Set([...catalog.values()].flatMap((entity) => toRequirementGroups(entity, rules).flat()));
