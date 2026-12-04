import { STEAM_BUILD_ID } from '../../shared/site.constants.ts';
import { MAX_AUTHOR_LENGTH, MAX_TITLE_LENGTH } from '../build-order.constants.ts';
import { isArmyStep, isBuildingCategory, isOnBuildingStep, toCatalogMap, toStepKind } from '../build-order.helpers.ts';
import { BASE_UID, REPLICATE_UID } from '../build-order.types.ts';
import { findMoltenFormOf } from '../build-editor/build-editor.molten.ts';
import { dropOrphanUnits } from '../build-editor/build-editor.queued.ts';
import { clampAt, sortTimed } from '../build-editor/build-editor.timed.ts';
import { getDefaultHeroId, getHeroPool } from '../catalog/catalog.helpers.ts';
import { toUpgradedUnitId } from '../catalog/catalog.unit-upgrades.ts';
import { resolveRules } from '../rules/rules.helpers.ts';
import { BASE_INDEX, REPLICATE_INDEX } from './link.constants.ts';
import { parseEntityRef } from './link.refs.ts';
import type { BuildEntity, BuildLink, QueuedStep, ResolvedBuild, SideCatalog, TimedStep } from '../build-order.types.ts';

// Tolerant: unknown steps, and units no building of the build can make, are dropped without a message; every other
// odd value falls back to a valid one (a producer out of range or not a building is Auto, a time is held to whole seconds, a loop
// on anything but a unit is dropped). A merge has no producer; a Replicate copy of a unit without energy cost is dropped (US-009).
// A turret pinned on a building that is not its unit, a molten form on a building that is not a Molten Core, is Auto
// (Mazar 2026-11-21).
export const resolveBuildLink = (link: BuildLink, factionCatalog: SideCatalog, mercenaryCatalog: SideCatalog | null): ResolvedBuild => {
  const catalog = toCatalogMap([...factionCatalog.entities, ...(mercenaryCatalog?.entities ?? [])]);
  const toEntity = (ref: string, kind: 'timed' | 'queued') => {
    const entityId = parseEntityRef(ref, link.factionId, link.mercenaryId);
    const entity = entityId === null ? undefined : catalog.get(entityId);
    return entity && toStepKind(entity) === kind ? entity : undefined;
  };
  const timedEntities = link.timed.map(({ ref }) => toEntity(ref, 'timed'));
  const queuedEntities = link.queued.map(({ ref }) => toEntity(ref, 'queued'));
  const uidByLinkIndex = new Map<number, string>();
  let count = 0;
  const nextUid = () => {
    count += 1;
    return `s${count}`;
  };
  timedEntities.forEach((entity, index) => entity && uidByLinkIndex.set(index, nextUid()));
  // A turret or a molten form (Mazar 2026-11-21) takes only the buildings it can be done in.
  const toProducerUid = (producerIndex: number | null, step?: BuildEntity) => {
    if (producerIndex === null) return undefined;
    const sites = step && toUnitUpgradeSites(step);
    if (producerIndex === BASE_INDEX) return sites ? undefined : BASE_UID;
    const entity = timedEntities[producerIndex];
    if (!entity || !isBuildingCategory(entity) || (sites && !sites.includes(entity.id))) return undefined;
    return uidByLinkIndex.get(producerIndex);
  };
  const timed = link.timed.flatMap((step, index): TimedStep[] => {
    const uid = uidByLinkIndex.get(index);
    const entity = timedEntities[index];
    if (uid === undefined || !entity) return [];
    const producerUid = isOnBuildingStep(entity) ? toProducerUid(step.producerIndex, entity) : undefined;
    return [
      {
        uid,
        entityId: entity.id,
        at: clampAt(step.at),
        ...(producerUid === undefined ? {} : { producerUid }),
        ...(step.targetRank === undefined ? {} : { targetRank: step.targetRank }),
      },
    ];
  });
  // Link index → uid of each queued step kept; uid → link index of the unit a molten form is linked to (Mazar 2026-12-02).
  const queuedUids = new Map<number, string>();
  const unitIndexes = new Map<string, number>();
  const queued = link.queued.flatMap((step, index): QueuedStep[] => {
    const entity = queuedEntities[index];
    const isCopy = step.producerIndex === REPLICATE_INDEX;
    if (!entity || (isCopy && entity.replicateEnergy === undefined)) return [];
    const uid = nextUid();
    queuedUids.set(index, uid);
    if (step.unitIndex !== undefined) unitIndexes.set(uid, step.unitIndex);
    // A merge has no producer; a molten form keeps the Molten Core it is pinned on (Mazar 2026-11-21).
    const hasNoProducer = isArmyStep(entity) && entity.category !== 'molten';
    const producerUid = isCopy ? REPLICATE_UID : hasNoProducer ? undefined : toProducerUid(step.producerIndex, entity);
    const at = step.at === null ? undefined : clampAt(step.at);
    // A loop is a unit's only: a harvester, an Altar hero, a recruit, a merge or a copy is made once.
    const repeat = step.repeat && entity.category === 'unit' && !isCopy;
    return [
      {
        uid,
        entityId: entity.id,
        ...(producerUid === undefined ? {} : { producerUid }),
        ...(at === undefined ? {} : { at }),
        ...(repeat && { repeat: true as const }),
        ...(isCopy && step.copyMolten && findMoltenFormOf(entity.id, catalog) && { copyMolten: true as const }),
        ...(step.targetRank === undefined ? {} : { targetRank: step.targetRank }),
      },
    ];
  });
  // A molten form keeps the unit it is linked to (Mazar 2026-12-02) when that unit is a step of the build of its type,
  // never a Replicate copy.
  const linkedQueued = queued.map((step) => {
    const form = catalog.get(step.entityId);
    const unitIndex = unitIndexes.get(step.uid);
    if (form?.category !== 'molten' || unitIndex === undefined) return step;
    if (link.queued[unitIndex]?.producerIndex === REPLICATE_INDEX) return step;
    const unit = queuedEntities[unitIndex];
    const unitUid = queuedUids.get(unitIndex);
    return unit?.category === 'unit' && unit.id === toUpgradedUnitId(form) && unitUid ? { ...step, unitUid } : step;
  });
  const build = dropOrphanUnits(
    {
      version: 3,
      dataVersion: STEAM_BUILD_ID,
      factionId: link.factionId,
      mercenaryId: link.mercenaryId,
      heroId: resolveHeroId(link, factionCatalog, mercenaryCatalog),
      title: toShortText(link.title, MAX_TITLE_LENGTH),
      author: toShortText(link.author, MAX_AUTHOR_LENGTH),
      timed: sortTimed(timed),
      queued: linkedQueued,
    },
    catalog,
  );
  return {
    build,
    isDataVersionChanged: link.dataVersion !== STEAM_BUILD_ID,
    linkDataVersion: link.dataVersion,
  };
};

// Buildings a turret is installed on (its Terror Tank or Dreadnought) or a molten form done in (a Molten Core); undefined
// for any other step.
const toUnitUpgradeSites = ({ category, appliesTo, requires }: BuildEntity) => {
  if (category === 'turret') return appliesTo;
  if (category === 'molten') return requires;
  return undefined;
};

// No hero stays no hero; a hero outside the setup pool becomes the default one.
const resolveHeroId = (link: BuildLink, factionCatalog: SideCatalog, mercenaryCatalog: SideCatalog | null) => {
  if (link.heroRef === null) return null;
  const pool = getHeroPool(factionCatalog.side, mercenaryCatalog?.side ?? null, resolveRules(link.factionId));
  const heroId = parseEntityRef(link.heroRef, link.factionId, link.mercenaryId);
  return pool.some((entry) => entry.heroId === heroId) ? heroId : getDefaultHeroId(pool);
};

// Cut by graphemes (what a reader sees as one character), so a joined emoji or a flag is never split.
// Without Intl.Segmenter, cut by code points: a joined emoji may then be split, never a surrogate pair.
const toShortText = (text: string, maxLength: number) => toGraphemes(text.trim()).slice(0, maxLength).join('');

const toGraphemes = (text: string) =>
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), ({ segment }) => segment)
    : Array.from(text);
