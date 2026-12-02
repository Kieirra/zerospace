import { describe, expect, it } from 'vitest';
import { MOLTEN_SITE_ID } from '../game-data/game-data.constants.ts';
import { getCatalog } from '../engine/engine.wiki-fixtures.ts';

// The energy reserve of a building (Mazar 2026-11-21): the Molten Core's only, not that of every building with energy
// in the data (Idal Conduit, Guardian Obelisk, Healing Obelisk, Nourishing Pod).
describe('Catalog: energy reserve', () => {
  it('should give no energy reserve to any Legion building', () => {
    expect(getCatalog('the-legion').entities.filter(({ energyMax }) => energyMax !== undefined).map(({ id }) => id)).toEqual([]);
  });

  it('should give one to the Molten Core', () => {
    expect(getCatalog('the-xol').entities.filter(({ energyMax }) => energyMax !== undefined).map(({ id }) => id)).toEqual([MOLTEN_SITE_ID]);
  });
});
