import { describe, expect, it } from 'vitest';
import {
  BARRACKS,
  BASE,
  ENTITIES,
  FREE_BUILDING,
  HEXITE_VAULT,
  LAB,
  SENTINEL,
  SUPPLY_PLATFORM,
  TRANSFORMATION,
  TURRET_PLATFORM,
  context,
  entity,
  values,
} from '../engine/engine.fixtures.ts';
import { toRequiredChain } from './catalog.requires.ts';
import type { BuildEntity } from '../build-order.types.ts';

const chainOf = (target: BuildEntity, available: string[] = [BASE.id], extra: BuildEntity[] = [], researchLocations = {}) =>
  toRequiredChain(target, new Set(available), context({ entities: [...ENTITIES, target, ...extra], values: values({ researchLocations }) }));

describe('Chain of requirements (US-010)', () => {
  it('should add the producer, then every requirement of a unit (all of them needed)', () => {
    const knight = entity('unit/knight', { producedBy: [BARRACKS.id], requires: [LAB.id, SUPPLY_PLATFORM.id] });

    expect(chainOf(knight)).toEqual([BARRACKS.id, LAB.id, SUPPLY_PLATFORM.id]);
  });

  it('should add the cheapest requirement of a building (one is enough), the first one on a tie', () => {
    const tower = entity('building/tower', { kind: 'building', category: 'building', requires: [HEXITE_VAULT.id, LAB.id, FREE_BUILDING.id] });

    expect(chainOf(tower)).toEqual([LAB.id]);
  });

  it('should add the cheapest building of a group of which one is enough (a recruit and its tier)', () => {
    const recruit = entity('unit/recruit', { producedBy: [BASE.id], requiresOneOf: [[HEXITE_VAULT.id, LAB.id]] });

    expect(chainOf(recruit)).toEqual([LAB.id]);
  });

  it('should add no building of a group when one of them is in the build already', () => {
    const recruit = entity('unit/recruit', { producedBy: [BASE.id], requiresOneOf: [[LAB.id, HEXITE_VAULT.id]] });

    expect(chainOf(recruit, [BASE.id, HEXITE_VAULT.id])).toEqual([]);
  });

  it('should refuse a unit no building is known to make', () => {
    expect(chainOf(entity('unit/ghost'))).toBeNull();
  });

  it('should add the location of a research after its requirements', () => {
    const research = entity('upgrade/drill', { kind: 'upgrade', category: 'research', requires: [LAB.id] });

    expect(chainOf(research, [BASE.id], [], { [research.id]: BARRACKS.id })).toEqual([LAB.id, BARRACKS.id]);
  });

  it('should add the transformation that makes the building of a producer', () => {
    const gunner = entity('unit/gunner', { producedBy: [TURRET_PLATFORM.id] });

    expect(chainOf(gunner)).toEqual([SUPPLY_PLATFORM.id, TRANSFORMATION.id]);
  });

  it('should add nothing when everything is in the build', () => {
    expect(chainOf(SENTINEL, [BASE.id, BARRACKS.id])).toEqual([]);
  });

  it('should refuse a cycle of requirements', () => {
    const first = entity('building/first', { kind: 'building', category: 'building', requires: ['test/building/second'] });
    const second = entity('building/second', { kind: 'building', category: 'building', requires: [first.id] });

    expect(chainOf(first, [BASE.id], [second])).toBeNull();
  });
});
