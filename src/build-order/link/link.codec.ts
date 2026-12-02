import { STEAM_BUILD_ID } from '../../shared/site.constants.ts';
import { BASE_UID, REPLICATE_UID } from '../build-order.types.ts';
import { BASE_INDEX, LINK_PREFIX, MAX_STEPS, REPLICATE_INDEX } from './link.constants.ts';
import { fromBase64Url, toBase64Url } from './link.base64.ts';
import { toEntityRef } from './link.refs.ts';
import type { Build, BuildLink, BuildLinkQueued, BuildLinkTimed, DecodeResult, KnownSides } from '../build-order.types.ts';

// `[ref, at]` or `[ref, at, producerIndex]`; `[ref]`, `[ref, producerIndex]`, `[ref, producerIndex | null, at]` or, for a
// loop, `[ref, producerIndex | null, at | null, 1]`; a molten form linked to a unit (Mazar 2026-12-02),
// `[ref, producerIndex | null, at | null, 0, unitIndex]`, the unit's index in `queued`; a Replicate copy of a molten
// unit (Mazar 2026-12-02), `[ref, -2, at | null, 2]` (a copy never loops).
type TimedTuple = [string, number, number?];
type QueuedTuple = [string, (number | null)?, (number | null)?, (0 | 1 | 2)?, number?];
// Data version, faction, mercenary ('' = none), hero ref ('' = none), title, author, timed, queued, then the indexes of
// the ★ in timed then queued (US-010, lot 8), first one first (Kieirra 2026-11-30), left out when there is none: a link
// of 8 stays valid, and a list in the order of the build gives that order.
type LinkTuple = [string, string, string, string, string, string, TimedTuple[], QueuedTuple[], unknown[]?];

// Always stamped with the current data version: a build opened then shared again takes it. A producer is written as
// its position in the encoded `timed` (-1 = base, -2 = Replicate, US-009), so the link needs no uid.
export const toBuildLink = (build: Build): BuildLink => {
  const timed = build.timed.flatMap((step) => {
    const ref = toEntityRef(step.entityId, build.factionId);
    return ref === null ? [] : [{ step, ref }];
  });
  const indexByUid = new Map(timed.map(({ step }, index) => [step.uid, index]));
  const queued = build.queued.flatMap((step) => {
    const ref = toEntityRef(step.entityId, build.factionId);
    return ref === null ? [] : [{ step, ref }];
  });
  const queuedIndexByUid = new Map(queued.map(({ step }, index) => [step.uid, index]));
  const toProducerIndex = (uid: string | undefined) => {
    if (uid === undefined) return null;
    if (uid === BASE_UID) return BASE_INDEX;
    return uid === REPLICATE_UID ? REPLICATE_INDEX : (indexByUid.get(uid) ?? null);
  };
  return {
    dataVersion: STEAM_BUILD_ID,
    factionId: build.factionId,
    mercenaryId: build.mercenaryId,
    heroRef: build.heroId === null ? null : toEntityRef(build.heroId, build.factionId),
    title: build.title,
    author: build.author,
    timed: timed.map(({ step, ref }) => ({ ref, at: step.at, producerIndex: toProducerIndex(step.producerUid), ...toRank(step) })),
    queued: queued.map(({ step, ref }) => {
      const repeat = step.repeat && { repeat: true as const };
      const unitIndex = step.unitUid === undefined ? undefined : queuedIndexByUid.get(step.unitUid);
      const unit = unitIndex !== undefined && { unitIndex };
      const copyMolten = step.copyMolten && { copyMolten: true as const };
      return { ref, producerIndex: toProducerIndex(step.producerUid), at: step.at ?? null, ...repeat, ...unit, ...copyMolten, ...toRank(step) };
    }),
  };
};

export const encodeBuild = (build: Build) => encodeBuildLink(toBuildLink(build));

// No catalog needed.
export const encodeBuildLink = (link: BuildLink) => {
  const tuple: unknown[] = [
    link.dataVersion,
    link.factionId,
    link.mercenaryId ?? '',
    link.heroRef ?? '',
    link.title,
    link.author,
    link.timed.map(toTimedTuple),
    link.queued.map(toQueuedTuple),
  ];
  const targets = [...link.timed, ...link.queued]
    .flatMap(({ targetRank }, index) => (targetRank === undefined ? [] : [{ targetRank, index }]))
    .sort((a, b) => a.targetRank - b.targetRank || a.index - b.index)
    .map(({ index }) => index);
  if (targets.length > 0) tuple.push(targets);
  return `${LINK_PREFIX}${toBase64Url(JSON.stringify(tuple))}`;
};

// Never throws: any other prefix (a `2.` link included), arity or type makes the whole link invalid.
export const decodeBuildCode = (code: string, sides: KnownSides): DecodeResult => {
  if (!code.startsWith(LINK_PREFIX)) return INVALID;
  const json = fromBase64Url(code.slice(LINK_PREFIX.length));
  const tuple = json === null ? undefined : parseJson(json);
  if (!isLinkTuple(tuple, sides)) return INVALID;
  const [dataVersion, factionId, mercenaryId, heroRef, title, author, timed, queued, targets = []] = tuple;
  const rankOf = toTargetRanks(targets);
  return {
    status: 'ok',
    link: {
      dataVersion,
      factionId,
      mercenaryId: mercenaryId === '' ? null : mercenaryId,
      heroRef: heroRef === '' ? null : heroRef,
      title,
      author,
      timed: timed.map(([ref, at, producerIndex = null], index) => ({ ref, at, producerIndex, ...rankOf(index) })),
      queued: queued.map(([ref, producerIndex = null, at = null, repeat, unitIndex], index) => ({
        ref,
        producerIndex,
        at,
        ...(repeat === 1 && { repeat: true as const }),
        ...(repeat === 2 && { copyMolten: true as const }),
        ...(unitIndex !== undefined && { unitIndex }),
        ...rankOf(timed.length + index),
      })),
    },
  };
};

const INVALID: DecodeResult = { status: 'invalid' };
const TUPLE_LENGTH = 8;
const toRank = ({ targetRank }: { targetRank?: number }) => (targetRank === undefined ? {} : { targetRank });

// Tolerant like the resolution: an index that is no whole number is skipped, an index met again keeps its first rank.
// Ranks 1, 2, 3… in the order of the list; an index that names no step takes a rank nothing reads.
const toTargetRanks = (targets: unknown[]) => {
  const ranks = new Map<number, number>();
  for (const index of targets) {
    if (Number.isInteger(index) && !ranks.has(index as number)) ranks.set(index as number, ranks.size + 1);
  }
  return (index: number) => toRank({ targetRank: ranks.get(index) });
};

const toTimedTuple = ({ ref, at, producerIndex }: BuildLinkTimed): TimedTuple =>
  producerIndex === null ? [ref, at] : [ref, at, producerIndex];

// The trailing null values are left out.
const toQueuedTuple = ({ ref, producerIndex, at, repeat, unitIndex, copyMolten }: BuildLinkQueued): QueuedTuple => {
  // A molten form is never a loop, nor a copy.
  if (unitIndex !== undefined) return [ref, producerIndex, at, 0, unitIndex];
  if (copyMolten) return [ref, producerIndex, at, 2];
  if (repeat) return [ref, producerIndex, at, 1];
  if (at !== null) return [ref, producerIndex, at];
  return producerIndex === null ? [ref] : [ref, producerIndex];
};

const isLinkTuple = (tuple: unknown, sides: KnownSides): tuple is LinkTuple => {
  if (!Array.isArray(tuple) || (tuple.length !== TUPLE_LENGTH && tuple.length !== TUPLE_LENGTH + 1)) return false;
  const [dataVersion, factionId, mercenaryId, heroRef, title, author, timed, queued, targets = []] = tuple;
  return (
    typeof dataVersion === 'string' &&
    typeof factionId === 'string' &&
    sides.factionIds.includes(factionId) &&
    typeof mercenaryId === 'string' &&
    (mercenaryId === '' || sides.mercenaryIds.includes(mercenaryId)) &&
    typeof heroRef === 'string' &&
    typeof title === 'string' &&
    typeof author === 'string' &&
    Array.isArray(timed) &&
    Array.isArray(queued) &&
    Array.isArray(targets) &&
    timed.length + queued.length <= MAX_STEPS &&
    timed.every(isTimedTuple) &&
    queued.every(isQueuedTuple)
  );
};

const isTimedTuple = (value: unknown): value is TimedTuple =>
  Array.isArray(value) &&
  (value.length === 2 || value.length === 3) &&
  typeof value[0] === 'string' &&
  typeof value[1] === 'number' &&
  (value.length === 2 || typeof value[2] === 'number');

const isQueuedTuple = (value: unknown): value is QueuedTuple =>
  Array.isArray(value) &&
  value.length >= 1 &&
  value.length <= 5 &&
  typeof value[0] === 'string' &&
  (value.length < 2 || value[1] === null || typeof value[1] === 'number') &&
  (value.length < 3 || typeof value[2] === 'number' || (value[2] === null && value.length >= 4)) &&
  // 2: a molten copy, a Replicate one only.
  (value.length < 4 || (value.length === 4 ? value[3] === 1 || (value[3] === 2 && value[1] === REPLICATE_INDEX) : value[3] === 0)) &&
  (value.length < 5 || Number.isInteger(value[4]));

const parseJson = (json: string): unknown => {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
};
