import { STEAM_BUILD_ID } from '../../shared/site.constants.ts';
import { toStepKind } from '../build-order.helpers.ts';
import { MAX_STEPS } from '../link/link.constants.ts';
import { createStepUids, isEmptyBuild, isFullBuild, isOnSide, removeSteps, toAllSteps, withOptional } from './build-editor.helpers.ts';
import { toDuplicatedSteps, toPastedSteps } from './build-editor.clipboard.ts';
import { linkMolten } from './build-editor.molten.ts';
import {
  addQueued,
  dropOrphanUnits,
  dropPickedHero,
  moveToLane,
  setCopyMolten,
  setQueuedAt,
  setQueuedProducer,
  setQueuedRepeat,
  setReplicateTarget,
  shiftQueuedAt,
} from './build-editor.queued.ts';
import { orderTargets, setTargets } from './build-editor.targets.ts';
import { addTimed, dropOrphanTurrets, setTimedAt, setTimedProducer, shiftTimedAt } from './build-editor.timed.ts';
import type { Build, BuildCatalog, QueuedStep, TimedStep } from '../build-order.types.ts';
import type { ClipboardResult, ClipboardSteps, PasteTarget } from './build-editor.clipboard.ts';

export interface EditorState {
  // null: the sides are being chosen.
  build: Build | null;
  // Steps added by the last action (add, paste, duplicate): the editor selects them.
  lastAddedUids: string[];
  // Last add, paste or duplicate refused: the build would pass MAX_STEPS.
  isFull: boolean;
  // Copies skipped by the last paste or duplicate (already in the build).
  skippedCount: number;
}

// `catalog`: faction + mercenary entities of the build, for the invariant "no unit without a building".
export type EditorAction =
  | { type: 'load'; build: Build }
  | { type: 'new' }
  | { type: 'create'; factionId: string; mercenaryId: string | null; heroId: string | null }
  | { type: 'reset' }
  | { type: 'set-faction'; factionId: string; heroId: string | null; catalog: BuildCatalog }
  | { type: 'set-mercenary'; mercenaryId: string | null; heroId: string | null; catalog: BuildCatalog }
  | { type: 'set-hero'; heroId: string }
  | { type: 'set-title'; title: string }
  | { type: 'set-author'; author: string }
  | { type: 'add-timed'; entityId: string; at: number; producerUid?: string }
  // `at`: the time of a unit card dropped on a lane (Kieirra 2026-11-19); absent, as soon as possible.
  | { type: 'add-queued'; entityId: string; producerUid?: string; at?: number }
  | { type: 'set-at'; uid: string; at: number }
  // `origins`: time each moved step leaves from, by uid, the left edge of its mark (the reducer never simulates).
  | { type: 'shift-at'; origins: Record<string, number>; delta: number }
  | { type: 'set-producer'; uid: string; producerUid?: string }
  // `shift`: the units also move in time (Kieirra 2026-11-19), as with `shift-at`, in the same action (one undo).
  | {
      type: 'move-to-lane';
      uids: string[];
      laneUid: string;
      beforeUid: string | null;
      shift?: { origins: Record<string, number>; delta: number };
    }
  | { type: 'set-queued-at'; uids: string[]; at: number | null }
  | { type: 'set-repeat'; uids: string[]; repeat: boolean }
  // The unit a Replicate copy targets (US-009).
  | { type: 'set-replicate-target'; uid: string; entityId: string }
  // Replicate copy of a molten unit (Mazar 2026-12-02).
  | { type: 'set-copy-molten'; uid: string; copyMolten: boolean }
  // Molten button (Mazar 2026-12-02): the unit and the Molten Core clicked.
  | { type: 'link-molten'; unitUid: string; coreUid: string; catalog: BuildCatalog }
  | { type: 'remove-steps'; uids: string[]; catalog: BuildCatalog }
  | { type: 'paste-steps'; steps: ClipboardSteps; target: PasteTarget; catalog: BuildCatalog }
  | { type: 'duplicate-steps'; uids: string[]; catalog: BuildCatalog }
  // Optimize (US-010): the whole build at once, one undo entry (a load would clear the history).
  | { type: 'replace-build'; build: Build; addedUids: string[] }
  // Requires (US-010): the missing buildings and researches then the step, timed ones at `at`, units in Auto.
  | { type: 'add-chain'; entityIds: string[]; at: number; catalog: BuildCatalog }
  // ★ targets of the right-click menu (US-010, lot 8), on the right-clicked step alone: set on every step, or taken off.
  | { type: 'set-target'; uids: string[]; isTarget: boolean }
  // Order of the ★ of the priorities card (Kieirra 2026-11-30): every prioritized step, first one first.
  | { type: 'order-targets'; uids: string[] };

export const INITIAL_EDITOR_STATE: EditorState = { build: null, lastAddedUids: [], isFull: false, skippedCount: 0 };

// Never computes a time: the build keeps click times, the production order and the pins only.
export const editorReducer = (state: EditorState, action: EditorAction): EditorState => {
  if (action.type === 'load') return { ...INITIAL_EDITOR_STATE, build: action.build };
  if (action.type === 'new') return INITIAL_EDITOR_STATE;
  if (action.type === 'create') return { ...INITIAL_EDITOR_STATE, build: createBuild(action) };
  const { build } = state;
  if (build === null) return state;
  switch (action.type) {
    case 'reset':
      return isEmptyBuild(build) ? state : toState(state, { ...build, timed: [], queued: [] });
    case 'set-faction': {
      const changed = { ...build, factionId: action.factionId, heroId: action.heroId };
      return toState(state, withoutOrphans(withoutSide(changed, build.factionId, action.catalog), action.catalog));
    }
    case 'set-mercenary': {
      const changed = { ...build, mercenaryId: action.mercenaryId, heroId: action.heroId };
      return toState(state, withoutOrphans(withoutSide(changed, build.mercenaryId, action.catalog), action.catalog));
    }
    case 'set-hero':
      return toState(state, dropPickedHero(withBuild(build, { heroId: action.heroId }), action.heroId));
    case 'set-title':
      return toState(state, withBuild(build, { title: action.title }));
    case 'set-author':
      return toState(state, withBuild(build, { author: action.author }));
    case 'add-timed': {
      if (isFullBuild(build)) return { ...state, isFull: true };
      const [uid] = createStepUids(build, 1);
      const step: TimedStep = { uid, entityId: action.entityId, at: action.at };
      const pinned = withOptional(step, 'producerUid', action.producerUid);
      return toState(state, addTimed(build, pinned), [uid]);
    }
    case 'add-queued': {
      if (isFullBuild(build)) return { ...state, isFull: true };
      const [uid] = createStepUids(build, 1);
      const step: QueuedStep = { uid, entityId: action.entityId };
      const pinned = withOptional(step, 'producerUid', action.producerUid);
      const added = addQueued(build, pinned);
      return toState(state, action.at === undefined ? added : setQueuedAt(added, [uid], action.at), [uid]);
    }
    case 'set-at':
      return toState(state, setTimedAt(build, action.uid, action.at));
    case 'shift-at':
      return toState(state, shiftQueuedAt(shiftTimedAt(build, action.origins, action.delta), action.origins, action.delta));
    case 'set-producer': {
      const isTimed = build.timed.some(({ uid }) => uid === action.uid);
      return toState(state, (isTimed ? setTimedProducer : setQueuedProducer)(build, action.uid, action.producerUid));
    }
    case 'move-to-lane': {
      const moved = moveToLane(build, action.uids, action.laneUid, action.beforeUid);
      return toState(state, action.shift ? shiftQueuedAt(moved, action.shift.origins, action.shift.delta) : moved);
    }
    case 'set-queued-at':
      return toState(state, setQueuedAt(build, action.uids, action.at));
    case 'set-repeat':
      return toState(state, setQueuedRepeat(build, action.uids, action.repeat));
    case 'set-replicate-target':
      return toState(state, setReplicateTarget(build, action.uid, action.entityId));
    case 'set-copy-molten':
      return toState(state, setCopyMolten(build, action.uid, action.copyMolten));
    case 'link-molten': {
      const [uid] = createStepUids(build, 1);
      const linked = linkMolten(build, action.unitUid, action.coreUid, action.catalog, uid);
      if (linked.addedUid !== null && isFullBuild(build)) return { ...state, isFull: true };
      return toState(state, linked.build, linked.addedUid === null ? [] : [linked.addedUid]);
    }
    case 'remove-steps':
      return toState(state, dropOrphanTurrets(withoutOrphans(removeSteps(build, action.uids), action.catalog), action.catalog));
    case 'paste-steps':
      return toCopiedState(state, toPastedSteps(build, action.steps, action.target, action.catalog), action.catalog);
    case 'duplicate-steps':
      return toCopiedState(state, toDuplicatedSteps(build, action.uids, action.catalog), action.catalog);
    case 'replace-build':
      return toState(state, action.build, action.addedUids);
    case 'add-chain': {
      if (build.timed.length + build.queued.length + action.entityIds.length > MAX_STEPS) return { ...state, isFull: true };
      const uids = createStepUids(build, action.entityIds.length);
      return toState(state, addChain(build, action, uids), uids);
    }
    case 'set-target':
      return toState(state, setTargets(build, action.uids, action.isTarget));
    case 'order-targets':
      return toState(state, orderTargets(build, action.uids));
  }
};

const createBuild = ({ factionId, mercenaryId, heroId }: Extract<EditorAction, { type: 'create' }>): Build => ({
  version: 3,
  dataVersion: STEAM_BUILD_ID,
  factionId,
  mercenaryId,
  heroId,
  title: '',
  author: '',
  timed: [],
  queued: [],
});

// The same build keeps the state, so the history gets no empty entry; the added uids of the last action are forgotten.
const toState = (state: EditorState, build: Build, lastAddedUids: string[] = []): EditorState =>
  build === state.build ? state : { ...INITIAL_EDITOR_STATE, build, lastAddedUids };

const toCopiedState = (state: EditorState, result: ClipboardResult, catalog: BuildCatalog): EditorState => {
  if (result.status === 'full') return { ...state, isFull: true, skippedCount: 0 };
  const build = withoutOrphans(result.build, catalog);
  const steps = new Set(toAllSteps(build).map(({ uid }) => uid));
  const next = toState(state, build, result.addedUids.filter((uid) => steps.has(uid)));
  return { ...next, skippedCount: result.skippedCount };
};

// Same uid order as the chain: at the same `at`, the canonical order keeps it.
const addChain = (build: Build, { entityIds, at, catalog }: Extract<EditorAction, { type: 'add-chain' }>, uids: string[]) =>
  entityIds.reduce((current, entityId, index) => {
    const entity = catalog.get(entityId);
    const uid = uids[index];
    return entity && toStepKind(entity) === 'queued' ? addQueued(current, { uid, entityId }) : addTimed(current, { uid, entityId, at });
  }, build);

const withoutOrphans = (build: Build, catalog: BuildCatalog) => dropOrphanUnits(build, catalog);

// The steps of the side left behind leave with it.
const withoutSide = (build: Build, sideId: string | null, catalog: BuildCatalog): Build => {
  if (sideId === null) return build;
  const isKept = ({ entityId }: { entityId: string }) => !isOnSide(entityId, sideId, catalog);
  return { ...build, timed: build.timed.filter(isKept), queued: build.queued.filter(isKept) };
};

const withBuild = (build: Build, changes: Partial<Pick<Build, 'heroId' | 'title' | 'author'>>): Build =>
  Object.entries(changes).every(([key, value]) => build[key as keyof typeof changes] === value) ? build : { ...build, ...changes };
