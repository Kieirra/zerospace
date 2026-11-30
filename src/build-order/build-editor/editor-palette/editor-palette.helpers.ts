import { toReplicateTarget } from '../../action-palette/action-palette.misc.ts';
import { canProduceOn, toStepKind } from '../../build-order.helpers.ts';
import { REPLICATE_UID } from '../../build-order.types.ts';
import { toRequiredSteps } from '../../catalog/catalog.requires.ts';
import { toLatestAt } from '../build-editor.timed.ts';
import type { Build, BuildEntity } from '../../build-order.types.ts';
import type { RequiresContext } from '../../catalog/catalog.requires.ts';
import type { EditorAction } from '../build-editor.reducer.ts';

// The action of a click on a card of 'Add step'. A building or research starts as soon as possible after the latest
// click of the build; a unit goes to the selected building when it can make it, else Auto (Kieirra 2026-11-19). The
// Replicate card adds a copy of the unit of the selected step, at the end of the queue (US-009). With Add requirements,
// a card missing steps adds them first, in one undo (US-010), never with a ★ (Kieirra 2026-11-30). null: nothing to add.
export const toAddAction = (
  entity: BuildEntity,
  build: Build,
  context: RequiresContext,
  selectedStepUid: string | null,
  isAutoRequires: boolean,
): EditorAction | null => {
  const { catalog } = context;
  const entityIds = isAutoRequires ? (toRequiredSteps(entity, build, context) ?? []) : [];
  if (entityIds.length > 1) return { type: 'add-chain', entityIds, at: toLatestAt(build), catalog };
  if (entity.category === 'replicate') {
    const target = toReplicateTarget(build, catalog, selectedStepUid);
    return target ? { type: 'add-queued', entityId: target.id, producerUid: REPLICATE_UID } : null;
  }
  if (toStepKind(entity) === 'timed') return { type: 'add-timed', entityId: entity.id, at: toLatestAt(build) };
  const isCapable = selectedStepUid !== null && canProduceOn(entity, selectedStepUid, build, catalog);
  return { type: 'add-queued', entityId: entity.id, ...(isCapable && selectedStepUid !== null ? { producerUid: selectedStepUid } : {}) };
};
