import { describe, expect, it } from 'vitest';
import { toRequirementGroups } from './engine.analysis.ts';
import {
  BARRACKS,
  BASE,
  ENTITIES,
  FREE_BUILDING,
  LAB,
  building,
  context,
  entity,
  known,
  messagesOf,
  orderOf,
  rules,
  simulate,
  unit,
  values,
} from './engine.fixtures.ts';
import type { BuildEntity } from '../build-order.types.ts';

// One building of a group is enough, like a recruit and the buildings of its tier (US-010).
const RECRUIT = entity('unit/recruit', { producedBy: [BASE.id], requiresOneOf: [[BARRACKS.id, LAB.id]] });
const withBank = (extra: BuildEntity[]) =>
  context({ entities: [...ENTITIES, ...extra], values: values({ startingHexite: known(1000) }) });

describe('Requirement groups (US-010)', () => {
  it('should read requires in the mode of the kind, then the groups of requiresOneOf', () => {
    const unitWithAll = { kind: 'unit' as const, requires: ['a', 'b'], requiresOneOf: [['c', 'd']] };
    const buildingWithAny = { kind: 'building' as const, requires: ['a', 'b'] };

    expect(toRequirementGroups(unitWithAll, rules())).toEqual([['a'], ['b'], ['c', 'd']]);
    expect(toRequirementGroups(buildingWithAny, rules())).toEqual([['a', 'b']]);
    expect(toRequirementGroups({ kind: 'building', requires: [] }, rules())).toEqual([]);
  });
});

describe('Simulation: one building of a group (US-010)', () => {
  it('should report a group with none of its buildings in the build, joined by or, and still place the step', () => {
    const recruit = unit(RECRUIT.id);
    const result = simulate([], [recruit], withBank([RECRUIT]));

    expect(messagesOf(result, recruit)).toEqual(['Requires Barracks or Lab.']);
    expect(orderOf(result, recruit).startAt).toBe(0);
  });

  it('should start once one building of the group is ready, with no error', () => {
    const recruit = unit(RECRUIT.id);
    const result = simulate([building(LAB.id, 0)], [recruit], withBank([RECRUIT]));

    expect(messagesOf(result, recruit)).toEqual([]);
    expect(orderOf(result, recruit)).toMatchObject({ clickAt: 20, startAt: 20 });
  });

  it('should take the first building of the group ready, not the first one clicked', () => {
    const recruit = unit(RECRUIT.id);
    const result = simulate([building(BARRACKS.id, 0), building(LAB.id, 5)], [recruit], withBank([RECRUIT]));

    expect(orderOf(result, recruit).startAt).toBe(25);
  });

  it('should wait for the requirement on a timed step until one building of the group is ready', () => {
    const tower = entity('building/tower', { kind: 'building', category: 'building', requiresOneOf: [[BARRACKS.id, LAB.id]] });
    const step = building(tower.id, 0);
    const result = simulate([building(BARRACKS.id, 0), step], [], withBank([tower]));

    expect(orderOf(result, step)).toMatchObject({ clickAt: 0, startAt: 30, waits: { requirement: 30 } });
  });

  it('should need the requires of the step too', () => {
    const guarded = { ...RECRUIT, requires: [FREE_BUILDING.id] };
    const recruit = unit(guarded.id);
    const result = simulate([building(LAB.id, 0)], [recruit], withBank([guarded]));

    expect(messagesOf(result, recruit)).toEqual(['Requires Free Building.']);
  });
});
