import { describe, expect, it } from 'vitest';
import { toAllSteps } from '../build-editor/build-editor.helpers.ts';
import { toXolBuild } from '../engine/engine.wiki-fixtures.ts';
import { runOnPage, toPageContext } from './optimizer.data-fixtures.ts';
import { toProblem } from './optimizer.problem.ts';

const XOL = (id: string) => `the-xol/${id}`;

// Two Molten Cores, three Xythers: a molten form as soon as possible, one at 4:20 set by the player (Mazar 2026-12-02).
const build = toXolBuild(
  [
    [XOL('building/power-core'), 0],
    [XOL('building/xyther-assembler'), 5],
    [XOL('building/molten-core'), 60],
    [XOL('building/molten-core'), 120],
  ],
  [
    { entityId: XOL('unit/xol-harvester') },
    { entityId: XOL('unit/xyther') },
    { entityId: XOL('unit/xyther') },
    { entityId: XOL('upgrade/molten-xyther') },
    { entityId: XOL('unit/xyther') },
    { entityId: XOL('upgrade/molten-xyther'), at: 260 },
  ],
);
const moltenSteps = (steps: typeof build) => toAllSteps(steps).filter(({ entityId }) => entityId === XOL('upgrade/molten-xyther'));

// Searched when the module loads: the search stays out of the 5 s of `it`, as in `optimizer.factions.data-fixtures.ts`.
const cases = (['optimize', 'rework'] as const).map((mode) => ({ mode, after: runOnPage(build, mode).build ?? build }));

describe('Optimize and Rework on Xol molten forms (Mazar 2026-12-02)', () => {
  it('should freeze every molten form', () => {
    const { frozen } = toProblem(build, toPageContext(build));

    expect(frozen.queued.map(({ uid }) => uid)).toEqual(['u4', 'u6']);
  });

  it.each(cases)('$mode: should keep the time chosen by the player and the forms as soon as possible', ({ after }) => {
    expect(moltenSteps(after)).toEqual(moltenSteps(build));
  });
});
