import { describe, expect, it } from 'vitest';
import { LAB, RESEARCH, SENTINEL, WORKER } from '../engine/engine.fixtures.ts';
import { ARMY, CATALOG, editing, queued, run, timed } from './build-editor.reducer.fixtures.ts';
import { editorHistoryReducer } from './build-editor.history.ts';
import { editorReducer } from './build-editor.reducer.ts';
import { toTargetLabels, toTargetUids } from './build-editor.targets.ts';

const start = { past: [], present: editing(ARMY), future: [], isEditingAuthor: false };
const targetsOf = (state: { build: typeof ARMY | null }) => toTargetUids(state.build ?? ARMY);

describe('Editor reducer: steps prioritized with ★ (US-010, lot 8)', () => {
  it('should prioritize every step of the menu in one undo entry, last in the order, and undo back', () => {
    const set = editorHistoryReducer(start, { type: 'set-target', uids: ['s5', 's1'], isTarget: true });

    expect(set.past).toHaveLength(1);
    expect(set.present.build?.timed[0]).toEqual({ ...timed('s1', ARMY.timed[0].entityId, 30), targetRank: 2 });
    expect(set.present.build?.queued[0]).toEqual({ ...queued('s5', SENTINEL.id, 's1'), targetRank: 1 });
    expect(targetsOf(set.present)).toEqual(['s5', 's1']);
    expect(editorHistoryReducer(set, { type: 'undo' }).present.build).toBe(ARMY);
  });

  it('should put a new ★ after the ones there are, keeping their ranks', () => {
    const set = run(ARMY, { type: 'set-target', uids: ['s2'], isTarget: true }, { type: 'set-target', uids: ['s2', 's6'], isTarget: true });

    expect(targetsOf(set)).toEqual(['s2', 's6']);
  });

  it('should unprioritize every step, back to the steps without the key', () => {
    const set = run(ARMY, { type: 'set-target', uids: ['s1', 's5'], isTarget: true });
    const removed = editorReducer(set, { type: 'set-target', uids: ['s1', 's5'], isTarget: false });

    expect(removed.build).toEqual(ARMY);
    expect(removed.build?.queued[0]).not.toHaveProperty('targetRank');
  });

  it('should keep the state, with no undo entry, when no step changes', () => {
    const set = editorHistoryReducer(start, { type: 'set-target', uids: ['s1'], isTarget: true });

    expect(editorHistoryReducer(set, { type: 'set-target', uids: ['s1'], isTarget: true })).toBe(set);
    expect(editorHistoryReducer(start, { type: 'set-target', uids: ['s1'], isTarget: false })).toBe(start);
    expect(editorHistoryReducer(start, { type: 'set-target', uids: ['unknown'], isTarget: true })).toBe(start);
  });

  it('should order the ★ of the priorities card in one undo entry, the same order keeping the state', () => {
    const set = editorHistoryReducer(start, { type: 'set-target', uids: ['s1', 's5', 's7'], isTarget: true });
    const ordered = editorHistoryReducer(set, { type: 'order-targets', uids: ['s7', 's1', 's5'] });

    expect(targetsOf(ordered.present)).toEqual(['s7', 's1', 's5']);
    expect(ordered.past).toHaveLength(2);
    expect(editorHistoryReducer(ordered, { type: 'order-targets', uids: ['s7', 's1', 's5'] })).toBe(ordered);
    expect(editorHistoryReducer(ordered, { type: 'order-targets', uids: ['s7'] })).toBe(ordered);
    expect(targetsOf(editorHistoryReducer(ordered, { type: 'undo' }).present)).toEqual(['s1', 's5', 's7']);
  });

  it('should take a removed ★ out of the order, the others keeping theirs', () => {
    const set = run(ARMY, { type: 'set-target', uids: ['s1', 's5', 's7'], isTarget: true });
    const removed = editorReducer(set, { type: 'remove-steps', uids: ['s5'], catalog: CATALOG });

    expect(targetsOf(removed)).toEqual(['s1', 's7']);
  });

  it('should prioritize the last step of a chain only, the step of the card, in the order of the clicks', () => {
    const chain = run(
      ARMY,
      { type: 'add-queued', entityId: WORKER.id, isTarget: true },
      { type: 'add-chain', entityIds: [LAB.id, RESEARCH.id, SENTINEL.id], at: 60, catalog: CATALOG, isTarget: true },
    );

    expect(targetsOf(chain)).toEqual(['s8', 's11']);
  });

  it('should prioritize a timed or a queued step added, and nothing without the flag', () => {
    const added = run(ARMY, { type: 'add-timed', entityId: LAB.id, at: 70, isTarget: true }, { type: 'add-queued', entityId: WORKER.id, isTarget: true });

    expect(targetsOf(added)).toEqual(['s8', 's9']);
    expect(toTargetUids(run(ARMY, { type: 'add-queued', entityId: WORKER.id }).build ?? ARMY)).toEqual([]);
  });

  it('should name a ★ by its entity, with its rank in the build when several of them are prioritized', () => {
    const set = run(ARMY, { type: 'set-target', uids: ['s6', 's1', 's5'], isTarget: true });

    expect(toTargetLabels(set.build ?? ARMY, CATALOG)).toEqual([
      { uid: 's6', label: `${SENTINEL.name} #2` },
      { uid: 's1', label: CATALOG.get(ARMY.timed[0].entityId)?.name },
      { uid: 's5', label: `${SENTINEL.name} #1` },
    ]);
  });
});
