import { describe, expect, it } from 'vitest';
import { orderTargets, toTargetUids } from '../build-editor/build-editor.targets.ts';
import { INITIAL_EDITOR_STATE, editorReducer } from '../build-editor/build-editor.reducer.ts';
import { toAddAction } from '../build-editor/editor-palette/editor-palette.helpers.ts';
import { createSimulationContext, simulateBuild } from '../engine/engine.ts';
import { getCatalog, getCatalogWithMisc, toBuild } from '../engine/engine.wiki-fixtures.ts';
import { toTargetCommand } from '../timeline/step-menu/step-menu.helpers.ts';
import { toTimelineItems } from '../timeline/timeline.helpers.ts';
import { toOutcome } from './hooks/use-optimizer.helpers.ts';
import { NO_GAIN_GENERATIONS } from './optimizer.constants.ts';
import { toRemoval } from './optimizer.removable.ts';
import { toTargetEnds } from './optimizer.score.ts';
import { createIsland, endSeeding, evolve, isSeeding, toBestBuild } from './optimizer.search.ts';
import type { Build } from '../build-order.types.ts';
import type { EditorAction } from '../build-editor/build-editor.reducer.ts';

const ROVER = 'free-corsairs/unit/corsair-rover';
const EXALTED = 'the-legion/unit/exalted';
const BARRACKS = 'the-legion/building/barracks';
const GARRISON_TOWER = 'the-legion/building/garrison-tower';
const GENERATIONS = 25;
const SEEDS = [1, 2, 3, 4];

const toContext = (build: Build) =>
  createSimulationContext(build, getCatalogWithMisc(build.factionId), build.mercenaryId ? getCatalog(build.mercenaryId) : null);

// A click on a card of Add step with Add requirements, as in the editor: its chain added, the step of the card last.
const add = (build: Build, entityId: string) => {
  const context = toContext(build);
  const entity = context.catalog.get(entityId);
  const action = entity && toAddAction(entity, build, context, null, true);
  const added = action && editorReducer({ ...INITIAL_EDITOR_STATE, build }, action);
  const uid = added?.lastAddedUids.at(-1);
  if (!added?.build || !uid) throw new Error(`Nothing added for ${entityId}`);
  return { build: added.build, uid };
};

// Prioritize ★ of the right-click menu on a step, the rest of the selection left alone.
const prioritize = (build: Build, uid: string) => {
  const { uids, isTarget } = toTargetCommand(uid, new Set(toTargetUids(build)));
  return editorReducer({ ...INITIAL_EDITOR_STATE, build }, { type: 'set-target', uids, isTarget }).build ?? build;
};

const run = (build: Build, ...actions: EditorAction[]) =>
  actions.reduce((current, action) => editorReducer({ ...INITIAL_EDITOR_STATE, build: current }, action).build ?? current, build);

// That click, then Prioritize ★ on the step of the card.
const click = (build: Build, entityId: string) => {
  const added = add(build, entityId);
  return prioritize(added.build, added.uid);
};

// A worker of the page, Rework: its Optimize search, then up to GENERATIONS more with every step free.
const rework = (build: Build, seed: number) => {
  const island = createIsland({ build, context: toContext(build), mode: 'rework' }, seed);
  while (island.generation < GENERATIONS && island.noGain < NO_GAIN_GENERATIONS && isSeeding(island)) evolve(island, 1);
  endSeeding(island);
  const end = island.generation + GENERATIONS;
  while (island.generation < end && island.noGain < NO_GAIN_GENERATIONS) evolve(island, 1);
  return toBestBuild(island).build;
};

// The builds of the 4 workers, the best one kept as on the page.
const toCase = (build: Build) => {
  const context = toContext(build);
  const outcome = toOutcome(
    build,
    SEEDS.map((seed) => rework(build, seed)),
    context,
    'rework',
  );
  const reworked = outcome.build ?? build;
  return { outcome, reworked, before: simulateBuild(build, context), after: simulateBuild(reworked, context) };
};

const entityIdsOf = (build: Build) => [...build.timed, ...build.queued].map(({ entityId }) => entityId);

// Kieirra 2026-11-29: an empty build, Add requirements on a Corsair Rover (a Barracks for its tier) then on an Exalted
// (a Bestiary, which is of the tier too).
const roverThenExalted = click(click(toBuild('the-legion', 'free-corsairs', []), ROVER), EXALTED);

// An empty build with Galavax, Add requirements on 4 Exalted then on Kraegar, a second hero.
const exaltedAndHero = ['the-legion/unit/exalted', EXALTED, EXALTED, EXALTED, 'the-legion/hero/kraegar'].reduce(
  click,
  { ...toBuild('the-legion', null, []), heroId: 'the-legion/hero/galavax' },
);

describe('Rework with ★ targets on the real data (US-010, lot 8)', () => {
  it('should let Rework remove the Barracks no target needs any more, never a target nor a base', () => {
    const withBase = { ...roverThenExalted, timed: [...roverThenExalted.timed, { uid: 's20', entityId: GARRISON_TOWER, at: 200 }] };
    const barracks = roverThenExalted.timed.find(({ entityId }) => entityId === BARRACKS);
    const { removableUids, keptEntityIds } = toRemoval(withBase, toContext(withBase), 'rework');

    expect(entityIdsOf(roverThenExalted)).toContain(BARRACKS);
    expect([...removableUids]).toEqual([barracks?.uid]);
    expect(keptEntityIds.size).toBe(0);
    expect(toRemoval(withBase, toContext(withBase), 'optimize').removableUids.size).toBe(0);
  });

  it('should remove only the duplicate producers without target, as before', () => {
    const untargeted = {
      ...roverThenExalted,
      queued: roverThenExalted.queued.map(({ targetRank: _, ...step }) => step),
    };

    expect(toRemoval(untargeted, toContext(untargeted), 'rework').removableUids.size).toBe(0);
  });

  const roverCase = toCase(roverThenExalted);
  const heroCase = toCase(exaltedAndHero);
  // The same ★, Kraegar first instead of last (Kieirra 2026-11-30).
  const heroFirstBuild = orderTargets(exaltedAndHero, [toTargetUids(exaltedAndHero)[4], ...toTargetUids(exaltedAndHero).slice(0, 4)]);
  const heroFirstCase = toCase(heroFirstBuild);
  const endsOf = (run: { orders: { stepUid: string; occurrence: number; entityId: string; endAt: number | null }[] }, build: Build) =>
    toTargetEnds(run, toTargetUids(build)) ?? [];

  it('should rework the Rover and the Exalted without the Barracks, the ★ n°1 never later, the n°2 earlier', () => {
    const { outcome, reworked, before, after } = roverCase;
    const [roverBefore, exaltedBefore] = endsOf(before, roverThenExalted);
    const [roverAfter, exaltedAfter] = endsOf(after, reworked);

    expect(outcome.kind).toBe('gain');
    expect(entityIdsOf(reworked)).not.toContain(BARRACKS);
    expect(outcome.reworked?.removedCount).toBe(1);
    expect(toTargetUids(reworked)).toEqual(toTargetUids(roverThenExalted));
    expect(after.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(roverAfter).toBeLessThanOrEqual(roverBefore);
    expect(exaltedAfter).toBeLessThan(exaltedBefore);
  });

  it('should rework 4 Exalted and a second hero into a valid build where every ★ is ready, the first ones earlier', () => {
    const { outcome, reworked, before, after } = heroCase;
    const endsBefore = endsOf(before, exaltedAndHero);
    const endsAfter = endsOf(after, reworked);

    expect(outcome.kind).toBe('gain');
    expect(endsAfter).toHaveLength(5);
    expect(after.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(after.steps.filter(({ endAt }) => endAt === null)).toEqual([]);
    // Measured (lot 8): 1:33, 2:01, 2:29, 2:57, 3:04 → 1:15, 1:43, 2:11, 2:49, 2:59.
    expect(endsAfter[0]).toBeLessThan(endsBefore[0]);
    expect(Math.max(...endsAfter)).toBeLessThan(Math.max(...endsBefore));
  });

  it('should get the ★ out in another order when their order changes: Kraegar first, Kraegar earlier', () => {
    const kraegarUid = toTargetUids(exaltedAndHero)[4];
    const endOf = (run: typeof heroCase.after, uid: string) => run.steps.find((step) => step.stepUid === uid)?.endAt ?? Infinity;
    // The first Exalted is out at its earliest in both orders (build 27273718): the next ones pay for Kraegar.
    const exaltedTime = (run: typeof heroCase.after) => toTargetUids(exaltedAndHero).slice(0, 4).reduce((sum, uid) => sum + endOf(run, uid), 0);

    expect(heroFirstCase.outcome.kind).toBe('gain');
    expect(endOf(heroFirstCase.after, kraegarUid)).toBeLessThan(endOf(heroCase.after, kraegarUid));
    expect(exaltedTime(heroCase.after)).toBeLessThan(exaltedTime(heroFirstCase.after));
  });
});

// Kieirra 2026-11-30: Add requirements on an Exalted (an Idal Conduit and a Bestiary come first, the chain selected), the
// Exalted in a loop until a Garrison Tower at 3:20, then Prioritize ★ on it.
describe('A ★ on a unit in a loop, on the real data (US-010, lot 8)', () => {
  const added = add(toBuild('the-legion', null, []), EXALTED);
  const looped = run(
    added.build,
    { type: 'set-repeat', uids: [added.uid], repeat: true },
    { type: 'add-timed', entityId: GARRISON_TOWER, at: 200 },
  );
  const build = prioritize(looped, added.uid);
  const { outcome, reworked, after } = toCase(build);

  it('should prioritize the right-clicked step alone, never its chain, before and after Rework', () => {
    expect(entityIdsOf(build)).toEqual(['the-legion/building/idal-conduit', 'the-legion/building/bestiary', GARRISON_TOWER, EXALTED]);
    expect(toTargetUids(build)).toEqual([added.uid]);
    expect(outcome.kind).toBe('gain');
    expect(toTargetUids(reworked)).toEqual([added.uid]);
  });

  it('should mark the step of the loop on the timeline, never its copies', () => {
    const items = toTimelineItems(after, toContext(reworked).catalog, reworked);

    expect(items.filter(({ stepUid }) => stepUid === added.uid).length).toBeGreaterThan(1);
    expect(items.filter(({ isTarget }) => isTarget).map(({ stepUid, occurrence }) => [stepUid, occurrence])).toEqual([[added.uid, 0]]);
  });

  it('should score the ready time of the first Exalted of the loop, never of a copy', () => {
    const first = after.orders.find(({ stepUid, occurrence }) => stepUid === added.uid && occurrence === 0);

    expect(toTargetEnds(after, toTargetUids(reworked))).toEqual([first?.endAt]);
  });
});
