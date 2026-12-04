import { toMoltenSiteUids } from '../build-order.helpers.ts';
import { toLaneId } from '../engine/engine.state.ts';
import { MOLTEN_SITE_ID } from '../game-data/game-data.constants.ts';
import { toItemKey } from './timeline.helpers.ts';
import type { Build, BuildCatalog, BuildEntity } from '../build-order.types.ts';
import type { OrderTiming } from '../engine/engine.types.ts';
import type { TimelineItem } from './timeline.types.ts';

// Molten order (Mazar 2026-11-21): the forms that start, by start then build order, numbered 1, 2, 3…; each unit gets
// the numbers of the forms done on it.
export const withMoltenNumbers = (items: TimelineItem[]) => {
  const forms = items
    .filter(({ molten, startAt }) => molten === 'form' && startAt !== null)
    .sort((a, b) => (a.startAt ?? 0) - (b.startAt ?? 0));
  const numberByForm = new Map(forms.map((form, index) => [toItemKey(form), index + 1]));
  const numbersByUnit = new Map<string, number[]>();
  for (const form of forms) {
    if (form.moltenOf === undefined) continue;
    numbersByUnit.set(form.moltenOf, [...(numbersByUnit.get(form.moltenOf) ?? []), numberByForm.get(toItemKey(form)) ?? 0]);
  }
  return items.map((item) => {
    const key = toItemKey(item);
    const numbers = numberByForm.has(key) ? [numberByForm.get(key) ?? 0] : numbersByUnit.get(key);
    return numbers ? { ...item, moltenNumbers: numbers } : item;
  });
};

// A molten form shows on the lane of the Molten Core it was done in, like what a building makes (Mazar 2026-11-21); one
// that never starts, on its pinned Molten Core, else on the first one of the build, else on the lane of its unit.
// A pin on a lane that is no Molten Core (a link) is left out.
export const toMoltenLaneId = (
  order: OrderTiming,
  entity: BuildEntity,
  build: Pick<Build, 'timed' | 'queued'>,
  catalog: BuildCatalog,
  laneLabels: Map<string, string>,
) => {
  if (order.siteLaneId) return order.siteLaneId;
  const pinned = build.queued.find(({ uid }) => uid === order.stepUid)?.producerUid;
  const sites = toMoltenSiteUids(entity, build, catalog);
  const uids = [...(pinned !== undefined && sites.includes(pinned) ? [pinned] : []), ...sites];
  return uids.map((uid) => toLaneId({ uid })).find((id) => laneLabels.has(id)) ?? order.laneId;
};

// A molten form, or a unit one of them made molten (Mazar 2026-11-21); a Molten Core (Mazar 2026-12-02).
export const toMolten = (entity: BuildEntity, order: OrderTiming): Pick<TimelineItem, 'molten' | 'moltenOf'> => {
  if (entity.id === MOLTEN_SITE_ID) return { molten: 'site' };
  const unit = order.inputs?.[0];
  if (entity.category === 'molten') return { molten: 'form', ...(unit && { moltenOf: toItemKey(unit) }) };
  return order.moltenBy && order.moltenBy.length > 0 ? { molten: 'unit' } : {};
};
