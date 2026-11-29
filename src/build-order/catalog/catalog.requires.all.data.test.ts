import { describe, expect, it } from 'vitest';
import { toPaletteTabs } from '../action-palette/action-palette.helpers.ts';
import { INITIAL_EDITOR_STATE, editorReducer } from '../build-editor/build-editor.reducer.ts';
import { toAddAction } from '../build-editor/editor-palette/editor-palette.helpers.ts';
import { simulateReal, sideFiles, toBuild, toRealContext } from '../engine/engine.wiki-fixtures.ts';
import type { PaletteTabId } from '../action-palette/action-palette.helpers.ts';
import type { Build } from '../build-order.types.ts';

// Every card of Add step, clicked with Add requirements on an empty build (US-010, Kieirra 2026-11-29): the steps added
// start, the card's own step included, and the engine reports no error. The faction cards with the first mercenary
// side, the mercenary cards with every faction. The setup hero is the one of the pool that takes the most supply. The
// Misc tab (talents, events, Replicate) is left out: its steps have no requirement and Replicate needs a unit selected.
// A recruit also gets a building of its tier (MercUnlock1/2/3), the cheapest of the faction.

const FACTION_TABS: PaletteTabId[] = ['buildings', 'units', 'research'];
const MERCENARY_TABS: PaletteTabId[] = ['mercenary'];

// Cards disabled for a reason that is no requirement: Add requirements cannot help them. No producer in the data; the
// Legion setup hero of the test, picked already (once rule).
const EXCLUDED: Record<string, string> = {
  'grell/unit/arkanid': 'Producer unknown in the game data.',
  'grell/unit/seedling': 'Producer unknown in the game data.',
  'valkaru/unit/valkaru-beast': 'Producer unknown in the game data.',
  'the-legion/hero/galavax': 'Already picked.',
};

const factionIds = sideFiles.filter(({ kind }) => kind === 'faction').map(({ id }) => id);
const mercenaryIds = sideFiles.filter(({ kind }) => kind === 'mercenary').map(({ id }) => id);

interface Click {
  name: string;
  factionId: string;
  mercenaryId: string;
  entityId: string;
  disabledReason: string | null;
  isRecruit: boolean;
  // Groups of which the build needs one building each: the tier of a recruit.
  requiresOneOf: string[][];
}

const toEmptyBuild = (factionId: string, mercenaryId: string): Build => {
  const build = toBuild(factionId, mercenaryId, []);
  const { heroPoolIds, catalog } = toRealContext(build);
  const [heroId] = [...heroPoolIds].sort((a, b) => (catalog.get(b)?.supply ?? 0) - (catalog.get(a)?.supply ?? 0));
  return { ...build, heroId: heroId ?? null };
};

const toClicks = (factionId: string, mercenaryId: string | null, tabIds: PaletteTabId[]): Click[] => {
  const side = mercenaryId ?? mercenaryIds[0];
  const build = toEmptyBuild(factionId, side);
  return toPaletteTabs(build, toRealContext(build), null, true)
    .filter(({ id }) => tabIds.includes(id))
    .flatMap(({ tiles }) => tiles)
    .map(({ entity, disabledReason }) => ({
      name: [factionId, ...(mercenaryId ? [mercenaryId] : []), entity.name].join(' / '),
      factionId,
      mercenaryId: side,
      entityId: entity.id,
      disabledReason,
      isRecruit: entity.category === 'mercenary-unit',
      requiresOneOf: entity.requiresOneOf ?? [],
    }));
};

const clicks = factionIds.flatMap((factionId) => [
  ...toClicks(factionId, null, FACTION_TABS),
  ...mercenaryIds.flatMap((mercenaryId) => toClicks(factionId, mercenaryId, MERCENARY_TABS)),
]);
const tested = clicks.filter(({ entityId }) => EXCLUDED[entityId] === undefined);
const excluded = clicks.filter(({ entityId }) => EXCLUDED[entityId] !== undefined);
const recruits = tested.filter(({ isRecruit }) => isRecruit);

const click = ({ factionId, mercenaryId, entityId }: Click) => {
  const empty = toEmptyBuild(factionId, mercenaryId);
  const context = toRealContext(empty);
  const entity = context.catalog.get(entityId);
  if (!entity) throw new Error(`No entity ${entityId}`);
  const action = toAddAction(entity, empty, context, null, true);
  const build = action && editorReducer({ ...INITIAL_EDITOR_STATE, build: empty }, action).build;
  if (!build) throw new Error(`Nothing added for ${entityId}`);
  return { build, result: simulateReal(build, context) };
};

describe('Add requirements on every card, real data (US-010)', () => {
  it('should cover every faction and every mercenary side', () => {
    expect(factionIds.length).toBeGreaterThan(0);
    expect(mercenaryIds.length).toBeGreaterThan(0);
    expect(tested.length).toBeGreaterThan(factionIds.length * mercenaryIds.length);
  });

  it.each(tested)('$name: the card is enabled', ({ disabledReason }) => {
    expect(disabledReason).toBeNull();
  });

  it.each(tested)('$name: every step added starts, the card itself included, no error', (tile) => {
    const { build, result } = click(tile);

    expect([...build.timed, ...build.queued].some(({ entityId }) => entityId === tile.entityId)).toBe(true);
    expect(result.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(result.steps.filter(({ startAt }) => startAt === null).map(({ stepUid }) => stepUid)).toEqual([]);
  });

  it('should give a tier to every recruit tested', () => {
    expect(recruits.length).toBeGreaterThan(0);
    expect(recruits.filter(({ requiresOneOf }) => requiresOneOf.length === 0).map(({ name }) => name)).toEqual([]);
  });

  it.each(recruits)('$name: a building of its tier is added', (tile) => {
    const { build } = click(tile);
    const ids = new Set([...build.timed, ...build.queued].map(({ entityId }) => entityId));

    expect(tile.requiresOneOf.every((group) => group.some((id) => ids.has(id)))).toBe(true);
  });

  it.each(excluded)('$name: excluded, the card stays off ($disabledReason)', ({ entityId, disabledReason }) => {
    expect(disabledReason).toBe(EXCLUDED[entityId]);
  });
});
