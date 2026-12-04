import { describe, expect, it } from 'vitest';
import { known, unknown } from '../engine/engine.fixtures.ts';
import { simulateBuild } from '../engine/engine.ts';
import { toBuild, toRealContext } from '../engine/engine.wiki-fixtures.ts';
import { toTileDisabledReason } from './action-palette.helpers.ts';
import type { Build, BuildEntity } from '../build-order.types.ts';

// Reason of the real entity in the build, read with the build's own catalog and rules.
const reasonOf = (build: Build, entityId: string, change: Partial<BuildEntity> = {}) => {
  const { catalog, rules } = toRealContext(build);
  const entity = catalog.get(entityId);
  if (!entity) throw new Error(`Unknown entity ${entityId}`);
  return toTileDisabledReason({ ...entity, ...change }, build, { catalog, rules });
};

const protectorate = (timed: [string, number][] = [], queued: string[] = []) => toBuild('protectorate', 'marran', timed, queued);

const legion = (queued: string[] = [], heroId: string | null = null) => ({
  ...toBuild('the-legion', null, [['the-legion/building/altar', 1]], queued),
  heroId,
});

const SUPPLY_PLATFORM: [string, number] = ['protectorate/building/supply-platform', 1];
const BARRACKS: [string, number] = ['protectorate/building/barracks', 1];
const MECHANICAL_LAB: [string, number] = ['protectorate/building/mechanical-research-lab', 1];
const SENTINEL = 'protectorate/unit/sentinel';

describe('toTileDisabledReason: producer', () => {
  it('should say the producer is unknown for a unit made by nothing in the data', () => {
    expect(reasonOf(protectorate(), 'protectorate/hero/prefect-aster')).toBe('Producer unknown in the game data.');
  });

  it('should ask for a Barracks first for a Barracks unit in a build without Barracks', () => {
    expect(reasonOf(protectorate([SUPPLY_PLATFORM]), SENTINEL)).toBe('Build a Barracks first.');
  });

  it('should join the producers with or', () => {
    const producedBy = ['protectorate/building/barracks', 'protectorate/building/skydock'];

    expect(reasonOf(protectorate(), SENTINEL, { producedBy })).toBe('Build a Barracks or Skydock first.');
  });

  it('should accept the starting base as a producer', () => {
    expect(reasonOf(protectorate(), 'protectorate/unit/prospector')).toBeNull();
  });

  it('should ask for a mercenary building first for its recruit', () => {
    expect(reasonOf(protectorate(), 'marran/unit/marran-badger')).toBe('Build a Marran Bulwark first.');
    // The Badger is a tier 2 recruit: an Assembly Plant (or a Skydock) unlocks it (MercUnlock2).
    expect(reasonOf(protectorate([['marran/building/marran-bulwark', 1], ['protectorate/building/assembly-plant', 1]]), 'marran/unit/marran-badger')).toBeNull();
  });
});

describe('toTileDisabledReason: requirements', () => {
  it('should join the alternatives of an any requirement with or', () => {
    expect(reasonOf(protectorate(), 'protectorate/building/barracks')).toBe(
      'Requires Sensor Platform, Supply Platform or Turret Platform.',
    );
  });

  it('should take a transformation of the build as its building', () => {
    const build = protectorate([SUPPLY_PLATFORM, ['protectorate/upgrade/sensor-platform', 2]]);

    expect(reasonOf({ ...build, timed: build.timed.slice(1) }, 'protectorate/building/barracks')).not.toBeNull();
    expect(reasonOf(build, 'protectorate/building/barracks')).toBeNull();
  });

  it('should name only the missing requirements of an all requirement, joined with and', () => {
    const eagle = 'protectorate/upgrade/eagle-tactics';

    expect(reasonOf(protectorate(), eagle)).toBe('Requires Mechanical Research Lab and Research Lab.');
    expect(reasonOf(protectorate([MECHANICAL_LAB]), eagle)).toBe('Requires Research Lab.');
  });

  it('should ask for the producer before the requirement of a unit', () => {
    expect(reasonOf(protectorate([SUPPLY_PLATFORM]), SENTINEL)).not.toMatch(/Requires/);
    expect(reasonOf(protectorate([SUPPLY_PLATFORM, BARRACKS]), SENTINEL)).toBe('Requires Research Lab.');
  });
});

// Recruits need one building of their tier (MercUnlock1/2/3 of the game files, US-010).
describe('toTileDisabledReason: tier of a recruit', () => {
  const OUTPOST: [string, number] = ['free-corsairs/building/free-corsair-mercenary-outpost', 1];
  const ROVER = 'free-corsairs/unit/corsair-rover';
  const FLAMER = 'free-corsairs/unit/corsair-flamer';
  const corsairs = (timed: [string, number][]) => toBuild('the-legion', 'free-corsairs', [OUTPOST, ...timed]);

  it('should ask for one building of the tier, joined with or', () => {
    expect(reasonOf(corsairs([]), ROVER)).toBe('Build a Barracks or Bestiary first.');
  });

  it('should take any building of the tier', () => {
    expect(reasonOf(corsairs([['the-legion/building/bestiary', 1]]), ROVER)).toBeNull();
    expect(reasonOf(corsairs([['the-legion/building/barracks', 1]]), ROVER)).toBeNull();
  });

  it('should ask for the building of tier 3 when the build has only one of tier 1', () => {
    expect(reasonOf(corsairs([['the-legion/building/barracks', 1]]), FLAMER)).toBe('Build a Terror Tower first.');
  });

  it('should ask for the mercenary building before the tier', () => {
    expect(reasonOf(toBuild('the-legion', 'free-corsairs', []), ROVER)).toBe('Build a Free Corsair Mercenary Outpost first.');
  });
});

describe('toTileDisabledReason: once per build', () => {
  it('should refuse a research already in the build', () => {
    const build = protectorate([MECHANICAL_LAB, ['protectorate/upgrade/jetpack', 2]]);

    expect(reasonOf(build, 'protectorate/upgrade/jetpack')).toBe('Already in the build.');
  });

  it('should name the research of the same exclusive group already in the build', () => {
    const build = protectorate([MECHANICAL_LAB, ['protectorate/upgrade/jetpack', 2]]);

    expect(reasonOf(build, 'protectorate/upgrade/antimatter-boosters')).toBe('Jetpack is already in the build.');
    expect(reasonOf(build, 'protectorate/upgrade/transport')).toBeNull();
  });

  it('should allow one copy of a mercenary building per match', () => {
    const bulwark = 'marran/building/marran-bulwark';

    expect(reasonOf(protectorate([SUPPLY_PLATFORM]), bulwark)).toBeNull();
    expect(reasonOf(protectorate([SUPPLY_PLATFORM, [bulwark, 1]]), bulwark)).toBe('Only one per match.');
  });

  it('should keep a building available more than once', () => {
    expect(reasonOf(protectorate([SUPPLY_PLATFORM, BARRACKS]), 'protectorate/building/barracks')).toBeNull();
  });
});

describe('toTileDisabledReason: Altar heroes', () => {
  it('should ask for the Altar first', () => {
    expect(reasonOf(toBuild('the-legion', null, []), 'the-legion/hero/galavax')).toBe('Build a Altar first.');
  });

  it('should refuse the setup hero and a hero already built', () => {
    const build = legion(['the-legion/hero/inquisitress'], 'the-legion/hero/kraegar');

    expect(reasonOf(build, 'the-legion/hero/kraegar')).toBe('Already picked.');
    expect(reasonOf(build, 'the-legion/hero/inquisitress')).toBe('Already picked.');
    expect(reasonOf(build, 'the-legion/hero/galavax')).toBeNull();
  });

  it('should refuse a third Altar hero: the Legion has 2 paid hero slots', () => {
    const build = legion(['the-legion/hero/inquisitress', 'the-legion/hero/galavax']);

    expect(reasonOf(build, 'the-legion/hero/kraegar')).toBe('No hero slot left: 3 heroes at most.');
  });
});

describe('toTileDisabledReason: turrets (Mazar 2026-11-21)', () => {
  const TANK: [string, number] = ['the-legion/building/terror-tank', 150];
  const DREADNOUGHT: [string, number] = ['the-legion/building/dreadnought', 150];
  const FLAME = 'the-legion/upgrade/flame-turret';
  const withTurrets = (tanks: number, turrets: number, units: [string, number][] = []) =>
    toBuild('the-legion', null, [
      ['the-legion/building/barracks', 0],
      ['the-legion/building/citadel', 40],
      ['the-legion/building/terror-tower', 90],
      ...Array.from({ length: tanks }, () => TANK),
      ...units,
      ...Array.from({ length: turrets }, (): [string, number] => [FLAME, 200]),
    ]);
  // Read from the lanes of the simulated build, with a full bank: every turret starts.
  const turretReasonOf = (build: Build, entityId: string) => {
    const context = toRealContext(build);
    const lanes = simulateBuild(build, {
      ...context,
      values: { ...context.values, startingHexite: known(5000), startingFlux: known(5000), startingSupply: unknown() },
    }).lanes;
    const entity = context.catalog.get(entityId);
    if (!entity) throw new Error(`Unknown entity ${entityId}`);
    return toTileDisabledReason(entity, build, { catalog: context.catalog, rules: context.rules, lanes });
  };

  it('should stay available while a place is left on a Terror Tank of the build', () => {
    expect(turretReasonOf(withTurrets(1, 3), FLAME)).toBeNull();
    expect(turretReasonOf(withTurrets(2, 7), 'the-legion/upgrade/gatling-gun')).toBeNull();
  });

  it('should be disabled once every place is taken, whatever the turret', () => {
    expect(turretReasonOf(withTurrets(1, 4), 'the-legion/upgrade/gatling-gun')).toBe('Turret limit reached: 1 Terror Tank × 4 turrets.');
    expect(turretReasonOf(withTurrets(2, 8), FLAME)).toBe('Turret limit reached: 2 Terror Tank × 4 turrets.');
  });

  it('should stay available while one Terror Tank has a place, though more turrets than places are pinned on the other', () => {
    const build = withTurrets(2, 0);
    const pinned = Array.from({ length: 5 }, (_, index) => ({ uid: `p${index}`, entityId: FLAME, at: 200, producerUid: 'b4' }));

    expect(turretReasonOf({ ...build, timed: [...build.timed, ...pinned] }, FLAME)).toBeNull();
  });

  it('should keep the turrets of the Dreadnought apart', () => {
    expect(turretReasonOf(withTurrets(1, 4, [DREADNOUGHT]), 'the-legion/upgrade/bomb-bay')).toBeNull();
  });
});

describe('toTileDisabledReason: Requires (US-010)', () => {
  const autoReasonOf = (build: Build, entityId: string) => {
    const context = toRealContext(build);
    const entity = context.catalog.get(entityId);
    if (!entity) throw new Error(`Unknown entity ${entityId}`);
    return toTileDisabledReason(entity, build, context, true);
  };
  const empty = toBuild('the-legion', null, []);

  it('should enable a card whose producer and requirements can be added', () => {
    expect(autoReasonOf(empty, 'the-legion/building/terror-tank')).toBeNull();
    expect(autoReasonOf(protectorate(), SENTINEL)).toBeNull();
  });

  it('should keep the reason of a unit made by nothing in the data', () => {
    expect(autoReasonOf(protectorate(), 'protectorate/hero/prefect-aster')).toBe('Producer unknown in the game data.');
  });

  it('should say the build is full when the chain does not fit in 200 steps', () => {
    const almostFull = toBuild('the-legion', null, [], Array<string>(198).fill('the-legion/unit/scouting-drone'));

    expect(autoReasonOf(almostFull, 'the-legion/building/terror-tank')).toBe('Build is full: 200 steps at most.');
  });
});
