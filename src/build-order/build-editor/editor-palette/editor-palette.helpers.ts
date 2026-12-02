import { toReplicateTarget } from '../../action-palette/action-palette.misc.ts';
import { canProduceOn, toLaneProducers, toStepKind } from '../../build-order.helpers.ts';
import { REPLICATE_UID } from '../../build-order.types.ts';
import { toRequiredSteps } from '../../catalog/catalog.requires.ts';
import { toLaneId } from '../../engine/engine.state.ts';
import { toLatestAt } from '../build-editor.timed.ts';
import type { Build, BuildCatalog, BuildEntity } from '../../build-order.types.ts';
import type { RequiresContext } from '../../catalog/catalog.requires.ts';
import type { SimulationResult } from '../../engine/engine.types.ts';
import type { EditorAction } from '../build-editor.reducer.ts';

// Click time of the turret, and the unit it is pinned on (none: Auto).
interface TurretAddition {
  at: number;
  producerUid?: string;
}

// A turret added by a click (Mazar 2026-11-21): pinned on the selected Terror Tank or Dreadnought when it has a place
// left, else Auto. Clicked when the first such unit with a place left is ready: the turrets of a unit are installed in
// parallel, so it starts at once, never waiting from the latest click of the build. Without any place left: the latest
// click, the engine tells the limit.
export const toTurretAddition = (
  turret: Pick<BuildEntity, 'appliesTo'>,
  build: Pick<Build, 'timed'>,
  catalog: BuildCatalog,
  result: Pick<SimulationResult, 'lanes'>,
  selectedStepUid: string | null,
): TurretAddition => {
  const free = toLaneProducers(build, catalog).flatMap(({ uid, entity }) => {
    const lane = result.lanes.find(({ id }) => id === toLaneId({ uid }));
    if (!lane?.turrets || !turret.appliesTo.includes(entity.id) || lane.turrets.count >= lane.turrets.max) return [];
    return [{ uid, at: Math.ceil(lane.readyAt) }];
  });
  const selected = free.find(({ uid }) => uid === selectedStepUid);
  if (selected) return { at: selected.at, producerUid: selected.uid };
  return { at: free.length === 0 ? toLatestAt(build) : Math.min(...free.map(({ at }) => at)) };
};

// The action of a click on a card of 'Add step'. A building or research starts as soon as possible after the latest
// click of the build; a unit goes to the selected building when it can make it, else Auto (Kieirra 2026-11-19). The
// Replicate card adds a copy of the unit of the selected step, at the end of the queue (US-009). A turret goes on the
// selected Terror Tank or Dreadnought when it has a place left, else Auto, when a place is free (Mazar 2026-11-21):
// `result` tells the places. With Add requirements, a card missing steps adds them first, in one undo (US-010), never
// with a ★ (Kieirra 2026-11-30). null: nothing to add.
export const toAddAction = (
  entity: BuildEntity,
  build: Build,
  context: RequiresContext,
  selectedStepUid: string | null,
  isAutoRequires: boolean,
  result: Pick<SimulationResult, 'lanes'> = { lanes: [] },
): EditorAction | null => {
  const { catalog } = context;
  const entityIds = isAutoRequires ? (toRequiredSteps(entity, build, context) ?? []) : [];
  if (entityIds.length > 1) return { type: 'add-chain', entityIds, at: toLatestAt(build), catalog };
  if (entity.category === 'replicate') {
    const target = toReplicateTarget(build, catalog, selectedStepUid);
    return target ? { type: 'add-queued', entityId: target.id, producerUid: REPLICATE_UID } : null;
  }
  if (entity.category === 'turret') {
    return { type: 'add-timed', entityId: entity.id, ...toTurretAddition(entity, build, catalog, result, selectedStepUid) };
  }
  if (toStepKind(entity) === 'timed') return { type: 'add-timed', entityId: entity.id, at: toLatestAt(build) };
  const isCapable = selectedStepUid !== null && canProduceOn(entity, selectedStepUid, build, catalog);
  return { type: 'add-queued', entityId: entity.id, ...(isCapable && selectedStepUid !== null ? { producerUid: selectedStepUid } : {}) };
};
