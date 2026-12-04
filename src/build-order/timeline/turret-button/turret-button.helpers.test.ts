import { describe, expect, it } from 'vitest';
import { createSimulationContext } from '../../engine/engine.ts';
import { getCatalog, toBuild } from '../../engine/engine.wiki-fixtures.ts';
import { isTurretUnitFull } from '../../build-order.helpers.ts';
import { toTurretChoices, toTurretCount } from './turret-button.helpers.ts';

const CATALOG = createSimulationContext(toBuild('the-legion', null, []), getCatalog('the-legion'), null).catalog;

describe('Turret button (Mazar 2026-12-02)', () => {
  it('should offer the 4 turrets of a Terror Tank, and only those', () => {
    expect(toTurretChoices(CATALOG, 'the-legion/building/terror-tank').map(({ name }) => name)).toEqual([
      'Flame Turret',
      'Gatling Gun',
      'Pulseforge Accelerator',
      'Shield Generator',
    ]);
  });

  it('should offer the 4 turrets of a Dreadnought', () => {
    expect(toTurretChoices(CATALOG, 'the-legion/building/dreadnought').map(({ name }) => name).sort()).toEqual([
      'Anti-air Missile Turret',
      'Bomb Bay',
      'Command Module',
      'Dreadnought Shield Generator',
    ]);
  });

  it('should offer nothing on another building', () => {
    expect(toTurretChoices(CATALOG, 'the-legion/building/barracks')).toEqual([]);
  });

  it('should tell the places taken and when the unit is full', () => {
    expect(toTurretCount({ count: 3, max: 4 })).toBe('3/4');
    expect(isTurretUnitFull({ count: 3, max: 4 })).toBe(false);
    expect(isTurretUnitFull({ count: 2, max: 2 })).toBe(true);
  });
});
