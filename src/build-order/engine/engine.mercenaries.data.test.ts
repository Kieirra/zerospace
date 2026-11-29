import { describe, expect, it } from 'vitest';
import { hasOrder, known, unknown } from './engine.fixtures.ts';
import { simulateReal, toBuild, toRealContext } from './engine.wiki-fixtures.ts';
import type { Build } from '../build-order.types.ts';
import type { ResolvedGameValues } from '../game-data/game-data.helpers.ts';
import type { SimulationContext, SimulationResult } from './engine.types.ts';

// Mercenary stacks read from the real data (`productionCharges`, Steam build 26626645). The Bulwark costs 25 Flux
// (Steam build 26864440) and the base mines none: the starting Flux pays it.
const BULWARK = 'marran/building/marran-bulwark';
const SKIMMER = 'marran/unit/marran-pulse-skimmer';
// A mercenary building requires a supply building of the faction (Building.Supply of the game files).
const SUPPLY_PLATFORM: [string, number] = ['protectorate/building/supply-platform', 0];
// The recruits of these tests are tier 1: the Barracks unlocks them (MercUnlock1), ready before the mercenary building.
const BARRACKS: [string, number] = ['protectorate/building/barracks', 0];

const withValues = (build: Build, values: Partial<ResolvedGameValues>): SimulationContext => {
  const context = toRealContext(build);
  return { ...context, values: { ...context.values, ...values } };
};

describe('Mercenaries: stacks of the data (1 at completion, 4 max, +1 every 90 s)', () => {
  const build = toBuild('protectorate', 'marran', [SUPPLY_PLATFORM, [BULWARK, 0], BARRACKS], [SKIMMER, SKIMMER, SKIMMER]);
  // More recruits than the starting 15 supply holds: the supply is left unchecked to test the stacks alone. The Bulwark
  // starts once its Supply Platform is done (0:12), so it is ready at 1:02.
  const result = simulateReal(build, withValues(build, { startingSupply: unknown(), startingHexite: known(5000), startingFlux: known(25) }));
  const recruits = result.orders.filter(({ entityId }) => entityId === SKIMMER);
  const lane = result.lanes.find(({ entityId }) => entityId === BULWARK);

  it('should recruit the 1st one at completion, then one per recharge', () => {
    expect(lane?.readyAt).toBe(62);
    expect(recruits.map(({ startAt }) => startAt)).toEqual([62, 152, 242]);
    expect(result.diagnostics.filter(({ severity }) => severity !== 'info')).toEqual([]);
  });

  it('should expose a known gauge starting at 1 stack', () => {
    expect(lane?.stacks).toMatchObject({ max: 4, isKnown: true });
    expect(lane?.stacks?.points[0]).toEqual({ t: 62, count: 1 });
  });
});

// First building and one recruit it produces, for each mercenary of the real data; Flux given since the base mines none.
const MERCENARY_RECRUITS: [string, string, string][] = [
  ['arandi', 'arandi/building/arandi-penumbra', 'arandi/unit/arandi-phoenix-guard'],
  ['chakru-kingdom', 'chakru-kingdom/building/temple-of-anqas', 'chakru-kingdom/unit/chakru-chaski'],
  ['chakru-kingdom', 'chakru-kingdom/building/temple-of-stars', 'chakru-kingdom/unit/chakru-clakjaw'],
  ['endari', 'endari/building/silent-hollow', 'endari/unit/endari-shade'],
  ['free-corsairs', 'free-corsairs/building/free-corsair-mercenary-outpost', 'free-corsairs/unit/corsair-raider'],
  ['marran', BULWARK, SKIMMER],
  ['valkaru', 'valkaru/building/valkaru-war-vault', 'valkaru/unit/valkaru-hound'],
];

describe('Mercenaries: real recruits of each mercenary', () => {
  it.each(MERCENARY_RECRUITS)('should recruit instantly with a stack when %s builds %s', (mercenaryId, building, unit) => {
    const build = toBuild('protectorate', mercenaryId, [SUPPLY_PLATFORM, [building, 0], BARRACKS], [unit]);
    const result = simulateReal(build, withValues(build, { startingFlux: known(500) }));
    const lane = result.lanes.find(({ entityId }) => entityId === building);
    const recruit = result.orders.find(({ entityId }) => entityId === unit);

    expect(result.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(recruit?.laneId).toBe(lane?.id);
    expect(recruit?.startAt).not.toBeNull();
    expect(recruit?.startAt).toBe(recruit?.endAt);
    expect(lane?.stacks).toMatchObject({ max: 4, isKnown: true });
    expect(lane?.stacks?.points.at(-1)?.count).toBe(0);
  });
});

// Mazar 2026-11-13: never twice the same mercenary building; a mercenary with two buildings (Chakru) may have both.
describe('Mercenaries: one copy of each mercenary building', () => {
  const ANQAS = 'chakru-kingdom/building/temple-of-anqas';
  const STARS = 'chakru-kingdom/building/temple-of-stars';

  // Over time: the copy clicked later is the one refused, whatever its place in `timed`.
  it('should refuse the later Marran Bulwark and ignore it', () => {
    const build = toBuild('protectorate', 'marran', [[BULWARK, 30], [BULWARK, 10]], [SKIMMER]);
    const result = simulateReal(build, withValues(build, { startingFlux: known(25) }));
    const late = result.steps.find(({ stepUid }) => stepUid === 'b1');

    expect(hasOrder(result, { uid: 'b1' })).toBe(false);
    expect(late?.diagnostics).toEqual([
      expect.objectContaining({
        code: 'duplicate-mercenary-building',
        severity: 'error',
        message: 'Only one Marran Bulwark per match: already built at 0:10.',
      }),
    ]);
    expect(result.lanes.filter(({ entityId }) => entityId === BULWARK).map(({ id }) => id)).toEqual(['lane:b2']);
  });

  it('should allow both Chakru temples, each with its own stacks', () => {
    const build = toBuild(
      'protectorate',
      'chakru-kingdom',
      [SUPPLY_PLATFORM, [ANQAS, 0], [STARS, 0], BARRACKS],
      ['chakru-kingdom/unit/chakru-chaski', 'chakru-kingdom/unit/chakru-clakjaw'],
    );
    const result = simulateReal(build, withValues(build, { startingHexite: known(5000), startingFlux: known(500) }));

    expect(result.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    for (const temple of [ANQAS, STARS]) {
      const lane = result.lanes.find(({ entityId }) => entityId === temple);
      expect(lane?.stacks?.points.map(({ count }) => count)).toEqual([1, 0]);
    }
  });
});

// Recruits need one building of their tier: MercUnlock1 (Barracks or Bestiary for the Legion), MercUnlock3 (Terror
// Tower), US-010. Flux and Hexite given: the tier alone is tested.
describe('Mercenaries: tier of a recruit, Legion with the Free Corsairs', () => {
  const IDAL_CONDUIT: [string, number] = ['the-legion/building/idal-conduit', 0];
  const OUTPOST: [string, number] = ['free-corsairs/building/free-corsair-mercenary-outpost', 0];
  const ROVER = 'free-corsairs/unit/corsair-rover';
  const FLAMER = 'free-corsairs/unit/corsair-flamer';

  const simulateCorsairs = (timed: [string, number][], recruit: string) => {
    const build = toBuild('the-legion', 'free-corsairs', [IDAL_CONDUIT, OUTPOST, ...timed], [recruit]);
    return simulateReal(build, withValues(build, { startingHexite: known(5000), startingFlux: known(500) }));
  };
  const errorsOf = (result: SimulationResult) => result.diagnostics.filter(({ severity }) => severity === 'error');

  it('should report a Rover forced into a build without Barracks nor Bestiary', () => {
    expect(errorsOf(simulateCorsairs([], ROVER))).toEqual([
      expect.objectContaining({ code: 'missing-requirement', message: 'Requires Barracks or Bestiary.', stepUid: 'u1' }),
    ]);
  });

  it('should recruit a Rover with a Bestiary alone, once it is ready', () => {
    const result = simulateCorsairs([['the-legion/building/bestiary', 0]], ROVER);
    const bestiary = result.lanes.find(({ entityId }) => entityId === 'the-legion/building/bestiary');
    const outpost = result.lanes.find(({ entityId }) => entityId === OUTPOST[0]);

    expect(errorsOf(result)).toEqual([]);
    expect(result.orders.find(({ entityId }) => entityId === ROVER)?.startAt).toBe(Math.max(bestiary?.readyAt ?? Infinity, outpost?.readyAt ?? Infinity));
  });

  it('should report a Flamer with only a Barracks: it needs the Terror Tower', () => {
    expect(errorsOf(simulateCorsairs([['the-legion/building/barracks', 0]], FLAMER))).toEqual([
      expect.objectContaining({ code: 'missing-requirement', message: 'Requires Terror Tower.', stepUid: 'u1' }),
    ]);
  });
});
