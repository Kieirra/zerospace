import { describe, expect, it } from 'vitest';
import { STEAM_BUILD_ID } from '../../shared/site.constants.ts';
import { getCatalog } from '../engine/engine.wiki-fixtures.ts';
import { decodeBuildCode, encodeBuild } from './link.codec.ts';
import { REPLICATE_INDEX } from './link.constants.ts';
import { resolveBuildLink } from './link.resolve.ts';
import type { Build, BuildLink, KnownSides } from '../build-order.types.ts';

const SIDES: KnownSides = { factionIds: ['protectorate', 'the-legion'], mercenaryIds: ['marran'] };
const PROTECTORATE = getCatalog('protectorate');
const MARRAN = getCatalog('marran');

const BUILD: Build = {
  version: 3,
  dataVersion: STEAM_BUILD_ID,
  factionId: 'protectorate',
  mercenaryId: 'marran',
  heroId: 'protectorate/hero/prefect-aster',
  title: 'Sentinel push',
  author: 'Mazar',
  timed: [
    { uid: 's1', entityId: 'protectorate/building/supply-platform', at: 20 },
    { uid: 's2', entityId: 'protectorate/building/barracks', at: 40 },
    { uid: 's3', entityId: 'protectorate/building/research-lab', at: 80 },
    { uid: 's4', entityId: 'protectorate/upgrade/turret-platform', at: 90, producerUid: 's1' },
    { uid: 's5', entityId: 'marran/building/marran-bulwark', at: 100 },
  ],
  queued: [
    { uid: 's6', entityId: 'protectorate/unit/prospector', producerUid: 'base' },
    { uid: 's7', entityId: 'protectorate/unit/sentinel', producerUid: 's2' },
    { uid: 's8', entityId: 'protectorate/unit/sentinel' },
    { uid: 's9', entityId: 'marran/unit/marran-pulse-skimmer', at: 150 },
  ],
};

const roundTrip = (build: Build) => {
  const decoded = decodeBuildCode(encodeBuild(build), SIDES);
  if (decoded.status !== 'ok') throw new Error('invalid link');
  return resolveBuildLink(decoded.link, PROTECTORATE, MARRAN);
};

const toLink = (fields: Partial<BuildLink>): BuildLink => ({
  dataVersion: STEAM_BUILD_ID,
  factionId: 'protectorate',
  mercenaryId: 'marran',
  heroRef: 'h.prefect-aster',
  title: '',
  author: '',
  timed: [],
  queued: [],
  ...fields,
});

const resolve = (fields: Partial<BuildLink>) => resolveBuildLink(toLink(fields), PROTECTORATE, MARRAN);

describe('Link v3: round trip', () => {
  it('should give back the same build, pins and recruit time included', () => {
    expect(roundTrip(BUILD)).toEqual({ build: BUILD, isDataVersionChanged: false, linkDataVersion: STEAM_BUILD_ID });
  });

  it('should number the steps s1 to sN, the timed ones first, and sort them by time', () => {
    const { build } = resolve({
      timed: [
        { ref: 'b.barracks', at: 50, producerIndex: null },
        { ref: 'b.supply-platform', at: 10, producerIndex: null },
      ],
      queued: [{ ref: 'u.prospector', producerIndex: null, at: null }],
    });

    expect(build.timed).toEqual([
      { uid: 's2', entityId: 'protectorate/building/supply-platform', at: 10 },
      { uid: 's1', entityId: 'protectorate/building/barracks', at: 50 },
    ]);
    expect(build.queued).toEqual([{ uid: 's3', entityId: 'protectorate/unit/prospector' }]);
  });
});

describe('Link v3: tolerant resolution', () => {
  it('should hold a time to whole seconds between 0 and the end', () => {
    const { build } = resolve({
      timed: [
        { ref: 'b.supply-platform', at: -5, producerIndex: null },
        { ref: 'b.barracks', at: 12.6, producerIndex: null },
        { ref: 'b.research-lab', at: 99_999, producerIndex: null },
      ],
    });

    expect(build.timed.map(({ at }) => at)).toEqual([0, 13, 1800]);
  });

  it('should make Auto a producer out of range or naming a step that is not a building', () => {
    const { build } = resolve({
      timed: [
        { ref: 'b.supply-platform', at: 0, producerIndex: null },
        { ref: 'r.hyperdense-rounds', at: 10, producerIndex: null },
      ],
      queued: [
        { ref: 'u.prospector', producerIndex: 7, at: null },
        { ref: 'u.prospector', producerIndex: 1, at: null },
        { ref: 'u.prospector', producerIndex: 0.5, at: null },
      ],
    });

    expect(build.queued.map(({ producerUid }) => producerUid)).toEqual([undefined, undefined, undefined]);
  });

  it('should drop the unknown refs, the steps in the wrong list and the units no building can make', () => {
    const resolved = resolve({
      timed: [
        { ref: 'b.nowhere', at: 0, producerIndex: null },
        { ref: 'u.prospector', at: 0, producerIndex: null },
      ],
      queued: [
        { ref: 'u.sentinel', producerIndex: null, at: null },
        { ref: 'u.prospector', producerIndex: null, at: null },
      ],
    });

    expect(resolved.build.timed).toEqual([]);
    expect(resolved.build.queued.map(({ entityId }) => entityId)).toEqual(['protectorate/unit/prospector']);
  });

  it('should keep the time of every queued step, a unit as a recruit (Kieirra 2026-11-19)', () => {
    const { build } = resolve({
      timed: [{ ref: 'mb.marran-bulwark', at: 0, producerIndex: null }],
      queued: [
        { ref: 'u.prospector', producerIndex: null, at: 30 },
        { ref: 'mu.marran-pulse-skimmer', producerIndex: null, at: 30 },
      ],
    });

    expect(build.queued.map(({ at }) => at)).toEqual([30, 30]);
  });

  it('should keep the loop of a unit and its pin, and drop the loop of a harvester', () => {
    const { build } = resolve({
      timed: [{ ref: 'b.barracks', at: 0, producerIndex: null }],
      queued: [
        { ref: 'u.sentinel', producerIndex: 0, at: null, repeat: true },
        { ref: 'u.prospector', producerIndex: -1, at: null, repeat: true },
      ],
    });

    expect(build.queued).toEqual([
      { uid: 's2', entityId: 'protectorate/unit/sentinel', producerUid: 's1', repeat: true },
      { uid: 's3', entityId: 'protectorate/unit/prospector', producerUid: 'base' },
    ]);
  });

  it('should replace a hero outside the pool by the default one and flag an older data version', () => {
    const resolved = resolve({ heroRef: 'h.nobody', dataVersion: 'old' });

    expect(resolved.build.heroId).toBe('protectorate/hero/prefect-aster');
    expect(resolved).toMatchObject({ isDataVersionChanged: true, linkDataVersion: 'old' });
  });
});

// Upgrades done on a unit (Mazar 2026-11-21): a turret or a molten form pinned on a building that cannot take it.
describe('Link v3: unit upgrade pinned on a wrong building', () => {
  const resolveSide = (factionId: string, fields: Partial<BuildLink>) =>
    resolveBuildLink(toLink({ factionId, mercenaryId: null, heroRef: null, ...fields }), getCatalog(factionId), null);

  it('should put a turret pinned on a building that is no unit with turrets back to Auto', () => {
    const { build } = resolveSide('the-legion', {
      timed: [
        { ref: 'b.barracks', at: 0, producerIndex: null },
        { ref: 'b.terror-tank', at: 200, producerIndex: null },
        { ref: 'r.flame-turret', at: 340, producerIndex: 0 },
        { ref: 'r.flame-turret', at: 360, producerIndex: 1 },
      ],
    });

    expect(build.timed.filter(({ entityId }) => entityId.endsWith('flame-turret')).map(({ producerUid }) => producerUid)).toEqual([undefined, 's2']);
  });

  it('should put a molten form pinned on a building that is no Molten Core back to Auto', () => {
    const { build } = resolveSide('the-xol', {
      timed: [
        { ref: 'b.xyther-assembler', at: 5, producerIndex: null },
        { ref: 'b.molten-core', at: 55, producerIndex: null },
      ],
      queued: [
        { ref: 'u.xyther', producerIndex: null, at: null },
        { ref: 'r.molten-xyther', producerIndex: 0, at: null },
        { ref: 'r.molten-xyther', producerIndex: 1, at: null },
      ],
    });

    expect(build.queued.filter(({ entityId }) => entityId.endsWith('molten-xyther')).map(({ producerUid }) => producerUid)).toEqual([undefined, 's2']);
  });

  it('should drop the link of a molten form to a Replicate copy, and keep the one to a unit', () => {
    const { build } = resolveSide('the-xol', {
      timed: [
        { ref: 'b.xyther-assembler', at: 5, producerIndex: null },
        { ref: 'b.molten-core', at: 55, producerIndex: null },
      ],
      queued: [
        { ref: 'u.xyther', producerIndex: null, at: null },
        { ref: 'u.xyther', producerIndex: REPLICATE_INDEX, at: 200 },
        { ref: 'r.molten-xyther', producerIndex: 1, at: null, unitIndex: 1 },
        { ref: 'r.molten-xyther', producerIndex: 1, at: null, unitIndex: 0 },
      ],
    });

    expect(build.queued.filter(({ entityId }) => entityId.endsWith('molten-xyther')).map(({ unitUid }) => unitUid)).toEqual([undefined, 's3']);
  });
});

describe('Link v3: steps prioritized with ★ (US-010, lot 8)', () => {
  it('should give back the ★ of a build in their order, timed and queued', () => {
    const ranks: Record<string, number> = { s9: 1, s3: 2, s7: 3 };
    const withRank = <S extends { uid: string }>(step: S) => (ranks[step.uid] ? { ...step, targetRank: ranks[step.uid] } : step);
    const prioritized: Build = { ...BUILD, timed: BUILD.timed.map(withRank), queued: BUILD.queued.map(withRank) };

    expect(roundTrip(prioritized).build).toEqual(prioritized);
  });

  it('should keep the rank on its step when an unknown step before it is dropped', () => {
    const { build } = resolve({
      timed: [{ ref: 'b.nothing', at: 0, producerIndex: null }, { ref: 'b.barracks', at: 10, producerIndex: null, targetRank: 3 }],
      queued: [{ ref: 'u.ghost', producerIndex: null, at: null, targetRank: 1 }, { ref: 'u.sentinel', producerIndex: null, at: null, targetRank: 2 }],
    });

    expect(build.timed).toEqual([{ uid: 's1', entityId: 'protectorate/building/barracks', at: 10, targetRank: 3 }]);
    expect(build.queued).toEqual([{ uid: 's2', entityId: 'protectorate/unit/sentinel', targetRank: 2 }]);
  });
});
