import { isMoltenSiteOf } from '../build-order.helpers.ts';
import { toUpgradedUnitId } from '../catalog/catalog.unit-upgrades.ts';
import { isReplicateStep } from '../engine/engine.replicate.ts';
import { withOptional } from './build-editor.helpers.ts';
import type { Build, BuildCatalog, BuildEntity, QueuedStep } from '../build-order.types.ts';

// Molten button (Mazar 2026-12-02): a unit of the build and a Molten Core clicked one after the other give a molten form
// linked to both, done in that Molten Core on a unit of that step.

// What a click in the Molten mode picked: a unit that can turn molten, a Molten Core, or nothing it can use.
export type MoltenPick = { kind: 'unit'; uid: string } | { kind: 'core'; uid: string } | null;

// Molten form of a unit entity: Roller, Xyther and Spectron only (Mazar 2026-11-21).
export const findMoltenFormOf = (unitEntityId: string, catalog: BuildCatalog): BuildEntity | undefined =>
  [...catalog.values()].find((entity) => entity.category === 'molten' && toUpgradedUnitId(entity) === unitEntityId);

// The Molten button shows for a faction with molten forms (the Xol).
export const hasMoltenForms = (catalog: BuildCatalog) => [...catalog.values()].some(({ category }) => category === 'molten');

// The Molten button is greyed out without a Molten Core in the build.
export const hasMoltenCore = (build: Pick<Build, 'timed'>, catalog: BuildCatalog) =>
  build.timed.some(({ entityId }) => isMoltenCore(entityId, catalog));

// A Replicate copy is never a unit to link: it makes one unit, and may come out molten already.
export const toMoltenPick = (build: Pick<Build, 'timed' | 'queued'>, uid: string, catalog: BuildCatalog): MoltenPick => {
  const timed = build.timed.find((step) => step.uid === uid);
  if (timed) return isMoltenCore(timed.entityId, catalog) ? { kind: 'core', uid } : null;
  const queued = build.queued.find((step) => step.uid === uid);
  const entity = queued && !isReplicateStep(queued) ? catalog.get(queued.entityId) : undefined;
  return entity?.category === 'unit' && findMoltenFormOf(entity.id, catalog) ? { kind: 'unit', uid } : null;
};

// A new form while the unit step has units left without one (a Roller step makes 2), else its last form moves to that
// Molten Core. `newUid`: the uid a new form takes.
export const linkMolten = (build: Build, unitUid: string, coreUid: string, catalog: BuildCatalog, newUid: string) => {
  const unit = build.queued.find(({ uid }) => uid === unitUid);
  const core = build.timed.find(({ uid }) => uid === coreUid);
  const unitEntity = unit && catalog.get(unit.entityId);
  const form = unitEntity && findMoltenFormOf(unitEntity.id, catalog);
  if (!unitEntity || !form || !core || !isMoltenSiteOf(form, core.entityId)) return { build, addedUid: null };
  const linked = build.queued.filter((step) => step.unitUid === unitUid);
  if (linked.length < unitEntity.count) {
    const step: QueuedStep = { uid: newUid, entityId: form.id, producerUid: coreUid, unitUid };
    return { build: { ...build, queued: [...build.queued, step] }, addedUid: newUid };
  }
  const last = linked[linked.length - 1];
  if (last.producerUid === coreUid) return { build, addedUid: null };
  const queued = build.queued.map((step) => (step === last ? withOptional(step, 'producerUid', coreUid) : step));
  return { build: { ...build, queued }, addedUid: null };
};

const isMoltenCore = (entityId: string, catalog: BuildCatalog) =>
  [...catalog.values()].some((entity) => entity.category === 'molten' && isMoltenSiteOf(entity, entityId));
