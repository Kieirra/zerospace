import { describe, expect, it } from 'vitest';
import { toBuild, toRealContext } from '../../engine/engine.wiki-fixtures.ts';
import { toTargetUids } from '../build-editor.targets.ts';
import { INITIAL_EDITOR_STATE, editorReducer } from '../build-editor.reducer.ts';
import { toAddAction } from './editor-palette.helpers.ts';
import type { Build } from '../../build-order.types.ts';

const EXALTED = 'the-legion/unit/exalted';
const BARRACKS = 'the-legion/building/barracks';

const click = (build: Build, entityId: string, isAutoRequires: boolean) => {
  const context = toRealContext(build);
  const entity = context.catalog.get(entityId);
  if (!entity) throw new Error(entityId);
  const action = toAddAction(entity, build, context, null, isAutoRequires);
  const next = action && editorReducer({ ...INITIAL_EDITOR_STATE, build }, action).build;
  if (!next) throw new Error(`Nothing added for ${entityId}`);
  return { action, build: next };
};

// In their order: the order of the clicks.
const targetsOf = (build: Build) =>
  toTargetUids(build).map((uid) => [...build.timed, ...build.queued].find((step) => step.uid === uid)?.entityId);

describe('Add requirements and ★ targets (US-010, lot 8)', () => {
  const empty = toBuild('the-legion', null, []);

  it('should mark the step of the card clicked, never its chain', () => {
    const { action, build } = click(empty, EXALTED, true);

    expect(action?.type).toBe('add-chain');
    expect([...build.timed, ...build.queued].length).toBeGreaterThan(2);
    expect(targetsOf(build)).toEqual([EXALTED]);
  });

  it('should mark the card with nothing missing too, a unit or a building', () => {
    const first = click(empty, EXALTED, true).build;
    const second = click(first, EXALTED, true);
    const building = click(second.build, BARRACKS, true);

    expect(second.action?.type).toBe('add-queued');
    expect(targetsOf(second.build)).toEqual([EXALTED, EXALTED]);
    expect(building.action?.type).toBe('add-timed');
    expect(targetsOf(building.build)).toEqual([EXALTED, EXALTED, BARRACKS]);
  });

  it('should mark nothing without Add requirements', () => {
    const { action, build } = click(empty, BARRACKS, false);

    expect(action).toEqual({ type: 'add-timed', entityId: BARRACKS, at: 0 });
    expect(targetsOf(click(build, EXALTED, false).build)).toEqual([]);
  });
});
