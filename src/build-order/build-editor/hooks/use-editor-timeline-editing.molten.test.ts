import { describe, expect, it } from 'vitest';
import { simulateBuild } from '../../engine/engine.ts';
import { toXolBuild, toXolContext } from '../../engine/engine.wiki-fixtures.ts';
import { toDropAction, toMoltenAction, toMoltenDropLabel } from './use-editor-timeline-editing.helpers.ts';

// Dragging the chip of a molten form (Mazar 2026-11-21): Molten Core ready 1:35, the Xyther ready before.
const TIMED: [string, number][] = [
  ['the-xol/building/power-core', 0],
  ['the-xol/building/xyther-assembler', 5],
  ['the-xol/building/molten-core', 55],
];

const buildWith = (at?: number) =>
  toXolBuild(TIMED, [{ entityId: 'the-xol/unit/xyther' }, { entityId: 'the-xol/upgrade/molten-xyther', ...(at === undefined ? {} : { at }) }]);

const actionOf = (at: number | undefined, delta: number) => {
  const build = buildWith(at);
  return toMoltenAction(build, simulateBuild(build, toXolContext(build)), 'u2', delta);
};

describe('Molten chip drag', () => {
  it('should set the time of the form from where it starts, by whole seconds', () => {
    expect(actionOf(undefined, 20)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: 115 });
  });

  it('should never go before the earliest, and change nothing near it when already as soon as possible', () => {
    expect(actionOf(undefined, -30)).toBeNull();
    expect(actionOf(undefined, 2)).toBeNull();
  });

  it('should go back to as soon as possible when released near the earliest', () => {
    expect(actionOf(120, -24)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: null });
    expect(actionOf(120, -60)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: null });
  });

  it('should go back to as soon as possible within 3 s of the earliest, not past it', () => {
    expect(actionOf(120, -22)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: null });
    expect(actionOf(120, -21)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: 99 });
  });

  it('should keep a form with a time moved right on the second it is released at, even near the earliest', () => {
    expect(actionOf(96, 1)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: 97 });
  });

  it('should tell the time and the Molten Core while dragging', () => {
    const asap = buildWith();
    const later = buildWith(120);

    expect(toMoltenDropLabel('u2', asap, simulateBuild(asap, toXolContext(asap)))).toBe('As soon as possible · 1:35 · Molten Core');
    expect(toMoltenDropLabel('u2', later, simulateBuild(later, toXolContext(later)))).toBe('Molten 2:00 · Molten Core');
  });
});

describe('Molten chip dropped on another lane (Mazar 2026-12-02)', () => {
  // Molten Cores b3 and b4, Xyther Assembler b2: the Molten button alone picks the Molten Core.
  const build = toXolBuild([...TIMED, ['the-xol/building/molten-core', 60]], [{ entityId: 'the-xol/unit/xyther' }, { entityId: 'the-xol/upgrade/molten-xyther' }]);
  const context = toXolContext(build);
  const result = simulateBuild(build, context);
  const dropOn = (laneId: string | null, delta = 0) =>
    toDropAction(build, result, context.catalog, { kind: 'molten', uid: 'u2' }, { t: 100, delta, laneId }, new Set());

  it('should never pin the form on another Molten Core, only move it in time', () => {
    expect(dropOn('lane:b4')).toBeNull();
    expect(dropOn('lane:b4', 20)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: 115 });
    expect(dropOn('lane:b2', 20)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: 115 });
  });
});

describe('Molten chip of a selection (Mazar 2026-12-02)', () => {
  const build = buildWith();
  const context = toXolContext(build);
  const result = simulateBuild(build, context);
  const dragChip = (selected: string[], delta: number) =>
    toDropAction(build, result, context.catalog, { kind: 'molten', uid: 'u2' }, { t: 100, delta, laneId: 'lane:b3' }, new Set(selected));
  const startOf = (uid: string) => result.steps.find(({ stepUid }) => stepUid === uid)?.startAt;

  it('should move the whole selection when the chip is part of it, as a step does', () => {
    expect(dragChip(['u1', 'u2'], 20)).toEqual({ type: 'shift-at', origins: { u1: startOf('u1'), u2: startOf('u2') }, delta: 20 });
    expect(dragChip(['u1', 'u2'], 0)).toBeNull();
  });

  it('should move the form alone when it is selected alone or not selected', () => {
    expect(dragChip(['u2'], 20)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: 115 });
    expect(dragChip(['u1'], 20)).toEqual({ type: 'set-queued-at', uids: ['u2'], at: 115 });
  });
});
