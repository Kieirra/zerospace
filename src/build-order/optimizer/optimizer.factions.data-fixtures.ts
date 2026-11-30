// Test fixtures only (US-010, lot 9): a build of about 5 min for each faction and each mercenary, Optimize and Rework run
// on it as on the page, and the checks of `optimizer.factions.*.data.test.ts`.
import { expect, it } from 'vitest';
import { STEAM_BUILD_ID } from '../../shared/site.constants.ts';
import { toAllSteps } from '../build-editor/build-editor.helpers.ts';
import { REPLICATE_UID } from '../build-order.types.ts';
import { simulateBuild } from '../engine/engine.ts';
import { getCatalogWithMisc, sideFiles, toBuild } from '../engine/engine.wiki-fixtures.ts';
import { decodeBuildCode, encodeBuild } from '../link/link.codec.ts';
import { resolveBuildLink } from '../link/link.resolve.ts';
import { runOnPage, toPageContext } from './optimizer.data-fixtures.ts';
import { isFrozenStep, isSupplyBuilding } from './optimizer.genome.ts';
import { isBaseDelayed, toBaseDeadlines, toScore } from './optimizer.score.ts';
import { toWeights } from './optimizer.weights.ts';
import type { Build, KnownSides, QueuedStep, TimedStep } from '../build-order.types.ts';
import type { SimulationContext, SimulationResult } from '../engine/engine.types.ts';
import type { OptimizerMode } from './optimizer.types.ts';

const times = <T,>(count: number, value: T) => Array<T>(count).fill(value);
const P = 'protectorate';
const G = 'grell';
const X = 'the-xol';
const L = 'the-legion';
const CREEPS: [string, number] = ['misc/event/tower-xp-creeps', 120];

// Queued steps after the ones of the build, numbered after its last 'u' uid.
const withQueued = (build: Build, steps: Omit<QueuedStep, 'uid'>[]): Build => {
  const last = Math.max(0, ...build.queued.map(({ uid }) => Number(uid.slice(1))));
  return { ...build, queued: [...build.queued, ...steps.map((step, index) => ({ uid: `u${last + index + 1}`, ...step }))] };
};

// The openings of `engine.fitness.data.test.ts`, then a Misc step, an expansion at 4:00 and a unit in a loop until it.
const legion = withQueued(
  toBuild(
    L,
    null,
    [
      [`${L}/building/idal-conduit`, 20],
      [`${L}/building/barracks`, 35],
      [`${L}/building/bestiary`, 40],
      [`${L}/building/citadel`, 90],
      [`${L}/upgrade/battle-frenzy`, 140],
      [`${L}/talent/improved-conduits`, 30],
      CREEPS,
      [`${L}/building/garrison-tower`, 240],
    ],
    [...times(6, `${L}/unit/legion-labourer`), ...times(4, `${L}/unit/thrall`), ...times(2, `${L}/unit/exalted`)],
  ),
  [{ entityId: `${L}/unit/thrall`, repeat: true }],
);

const protectorate = withQueued(
  toBuild(
    P,
    null,
    [
      [`${P}/building/supply-platform`, 0],
      [`${P}/building/barracks`, 15],
      [`${P}/building/research-lab`, 55],
      [`${P}/upgrade/longshot-calibration`, 80],
      [`${P}/upgrade/operating-tower-turret`, 90],
      [`${P}/building/operating-tower`, 100],
      ['misc/event/reinforcements-sentinel', 150],
      CREEPS,
      [`${P}/building/operating-tower`, 240],
    ],
    [...times(4, `${P}/unit/prospector`), ...times(2, `${P}/unit/commando`), ...times(2, `${P}/unit/sentinel`)],
  ),
  [{ entityId: `${P}/unit/commando`, repeat: true }],
);

const grell = withQueued(
  toBuild(
    G,
    null,
    [
      [`${G}/building/nourishing-pod`, 0],
      [`${G}/building/broodwomb`, 15],
      [`${G}/building/young-canopy`, 80],
      [`${G}/upgrade/extensor-adaptation`, 110],
      [`${G}/talent/rapid-germination`, 60],
      CREEPS,
      [`${G}/building/bloomwell`, 240],
    ],
    [...times(4, `${G}/unit/gatherer`), ...times(4, `${G}/unit/stinger`), ...times(3, `${G}/unit/lasher`)],
  ),
  [{ entityId: `${G}/unit/stinger`, repeat: true }],
);

// With its Spectral Foundry, a merge of 2 Rollers into an Echo, then a Replicate of that Echo at 3:20.
const toXol = (harvesters: number) =>
  withQueued(
    toBuild(
      X,
      null,
      [
        [`${X}/building/power-core`, 0],
        [`${X}/building/xyther-assembler`, 5],
        [`${X}/building/gyroforge`, 30],
        [`${X}/building/molten-core`, 90],
        [`${X}/building/spectral-foundry`, 40],
        [`${X}/talent/efficient-replication`, 60],
        CREEPS,
        [`${X}/building/world-engine`, 240],
      ],
      [...times(2, `${X}/unit/xol-harvester`), ...times(3, `${X}/unit/xyther`), ...times(harvesters - 2, `${X}/unit/xol-harvester`)],
    ),
    [
      { entityId: `${X}/unit/roller` },
      { entityId: `${X}/unit/roller` },
      { entityId: `${X}/unit/echo` },
      { entityId: `${X}/unit/echo`, producerUid: REPLICATE_UID, at: 200 },
      { entityId: `${X}/unit/xyther`, repeat: true },
    ],
  );

// The build of a faction with a mercenary: supply buildings for the recruits, the mercenary buildings and their Misc
// talent, two recruits.
const withMercenary = (build: Build, mercenaryId: string, timed: [string, number][], recruits: string[]): Build => {
  const added = timed.map(([entityId, at], index) => ({ uid: `b${build.timed.length + index + 1}`, entityId, at }));
  return withQueued({ ...build, mercenaryId, timed: [...build.timed, ...added] }, recruits.map((entityId) => ({ entityId })));
};

// By faction: its build, then each mercenary once on it. One test file a faction: vitest runs the searches side by side.
export const BUILDS_BY_FACTION = {
  legion: {
    Legion: legion,
    'Legion + Free Corsairs': withMercenary(
      legion,
      'free-corsairs',
      [
        [`${L}/building/idal-conduit`, 140],
        ['free-corsairs/building/free-corsair-mercenary-outpost', 130],
        ['free-corsairs/talent/entrenched-hideouts', 100],
      ],
      times(2, 'free-corsairs/unit/corsair-raider'),
    ),
  },
  protectorate: {
    Protectorate: protectorate,
    "Protectorate + Cha'Kru Kingdom": withMercenary(
      protectorate,
      'chakru-kingdom',
      [
        [`${P}/building/supply-platform`, 140],
        [`${P}/building/supply-platform`, 180],
        ['chakru-kingdom/building/temple-of-anqas', 130],
        ['chakru-kingdom/building/temple-of-stars', 170],
      ],
      ['chakru-kingdom/unit/chakru-chaski', 'chakru-kingdom/unit/chakru-clakjaw'],
    ),
  },
  grell: {
    Grell: grell,
    'Grell + Endari': withMercenary(
      grell,
      'endari',
      [
        [`${G}/building/nourishing-pod`, 140],
        [`${G}/building/nourishing-pod`, 180],
        ['endari/building/silent-hollow', 130],
        ['endari/talent/they-writhe', 200],
      ],
      times(2, 'endari/unit/endari-shade'),
    ),
    'Grell + Valkaru': withMercenary(
      grell,
      'valkaru',
      [
        [`${G}/building/nourishing-pod`, 140],
        [`${G}/building/nourishing-pod`, 180],
        ['valkaru/building/valkaru-war-vault', 130],
        ['valkaru/talent/hounds-of-war', 100],
      ],
      times(2, 'valkaru/unit/valkaru-hound'),
    ),
  },
  xol: {
    Xol: toXol(4),
    // Lore of Flux brings a harvester: one less queued, under the cap of 4.
    'Xol + Arandi': withMercenary(
      toXol(3),
      'arandi',
      [
        [`${X}/building/power-core`, 140],
        ['arandi/building/arandi-penumbra', 130],
        ['arandi/talent/lore-of-flux', 90],
      ],
      times(2, 'arandi/unit/arandi-phoenix-guard'),
    ),
    'Xol + Marran': withMercenary(
      toXol(4),
      'marran',
      [
        [`${X}/building/power-core`, 140],
        [`${X}/building/power-core`, 190],
        ['marran/building/marran-bulwark', 130],
      ],
      times(2, 'marran/unit/marran-pulse-skimmer'),
    ),
  },
} satisfies Record<string, Record<string, Build>>;

export interface PageCase {
  name: string;
  mode: OptimizerMode;
  build: Build;
  after: Build;
  context: SimulationContext;
}

// Optimize and Rework on each build, searched when the module loads: the search stays out of the 5 s of `it`.
export const toPageCases = (builds: Record<string, Build>): PageCase[] =>
  Object.entries(builds).flatMap(([name, build]) =>
    (['optimize', 'rework'] as const).map((mode) => ({
      name,
      mode,
      build,
      after: runOnPage(build, mode).build ?? build,
      context: toPageContext(build),
    })),
  );

const SIDES: KnownSides = {
  factionIds: sideFiles.filter(({ kind }) => kind === 'faction').map(({ id }) => id),
  mercenaryIds: sideFiles.filter(({ kind }) => kind === 'mercenary').map(({ id }) => id),
};

// Harvesters and supply buildings go anywhere with Optimize; the frozen steps keep their time.
const isOrdered = (step: TimedStep | QueuedStep, { catalog }: SimulationContext) => {
  const entity = catalog.get(step.entityId);
  return entity !== undefined && entity.category !== 'harvester' && !isSupplyBuilding(entity) && !isFrozenStep(step, catalog);
};

const startsOf = (result: SimulationResult) => new Map(result.steps.map(({ stepUid, startAt }) => [stepUid, startAt]));

// The ordered steps of the original build by their start in `result`, a tie by their start in the original one.
const toOrder = (build: Build, result: SimulationResult, before: SimulationResult, context: SimulationContext) => {
  const [after, original] = [startsOf(result), startsOf(before)];
  const startIn = (starts: Map<string, number | null>, uid: string) => starts.get(uid) ?? Infinity;
  return toAllSteps(build)
    .filter((step) => isOrdered(step, context))
    .map(({ uid }) => uid)
    .sort((a, b) => startIn(after, a) - startIn(after, b) || startIn(original, a) - startIn(original, b));
};

// The link of the build, read back by the page and encoded again.
const toLinkRoundTrip = (build: Build, context: SimulationContext) => {
  const code = encodeBuild({ ...build, dataVersion: STEAM_BUILD_ID });
  const decoded = decodeBuildCode(code, SIDES);
  if (decoded.status !== 'ok') return { code, again: '', endTime: Number.NaN };
  const mercenary = build.mercenaryId ? getCatalogWithMisc(build.mercenaryId) : null;
  const read = resolveBuildLink(decoded.link, getCatalogWithMisc(build.factionId), mercenary).build;
  return { code, again: encodeBuild(read), endTime: simulateBuild(read, context).endTime };
};

// The checks of every case (Kieirra 2026-11-30).
export const itChecksEachCase = (cases: PageCase[]) => {
  it.each(cases)('$name, $mode: should give a valid build, every step started', ({ after, context }) => {
    const result = simulateBuild(after, context);

    expect(result.diagnostics.filter(({ severity }) => severity === 'error')).toEqual([]);
    expect(result.steps.filter(({ startAt }) => startAt === null)).toEqual([]);
  });

  it.each(cases)('$name, $mode: should never do worse than the original, nor have a base ready later', ({ build, after, context }) => {
    const before = simulateBuild(build, context);
    const result = simulateBuild(after, context);
    const deadlines = toBaseDeadlines(before, context.catalog);
    const scoreOf = (run: SimulationResult) => toScore({ ...run, isValid: true }, before.endTime, toWeights(context), deadlines);

    expect(result.endTime).toBeLessThanOrEqual(before.endTime);
    expect(scoreOf(result)).toBeGreaterThanOrEqual(scoreOf(before));
    expect(isBaseDelayed(result, deadlines)).toBe(false);
  });

  it.each(cases)('$name, $mode: should keep the talents, Misc steps and Replicate copies, never started later', ({ build, after, context }) => {
    const frozen = toAllSteps(build).filter((step) => isFrozenStep(step, context.catalog));
    const [before, result] = [startsOf(simulateBuild(build, context)), startsOf(simulateBuild(after, context))];
    const steps = new Map(toAllSteps(after).map((step) => [step.uid, step]));

    expect(frozen.length).toBeGreaterThan(0);
    expect(frozen.map(({ uid }) => steps.get(uid))).toEqual(frozen);
    for (const { uid } of frozen) expect(result.get(uid)).toBeLessThanOrEqual(before.get(uid) ?? Infinity);
  });

  it.each(cases.filter(({ mode }) => mode === 'optimize'))('$name, optimize: should keep the order of the original build', ({ build, after, context }) => {
    const before = simulateBuild(build, context);

    expect(toOrder(build, simulateBuild(after, context), before, context)).toEqual(toOrder(build, before, before, context));
  });

  it.each(cases.filter(({ mode }) => mode === 'rework'))('$name, rework: should give no loop a click time (Kieirra 2026-11-30)', ({ after }) => {
    expect(after.queued.filter(({ repeat, at }) => repeat && at !== undefined)).toEqual([]);
  });

  it.each(cases)('$name, $mode: should read back its link without loss', ({ after, context }) => {
    const { code, again, endTime } = toLinkRoundTrip(after, context);

    expect(again).toBe(code);
    expect(endTime).toBe(simulateBuild(after, context).endTime);
  });
};
