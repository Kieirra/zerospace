import { describe, expect, it } from 'vitest';
import { PRIORITIES_KEY, readPriorities, savePriorities } from '../build-editor/build-editor.storage.ts';
import { toBuild, toRealContext } from '../engine/engine.wiki-fixtures.ts';
import { DEFAULT_PRIORITIES, isDefaultPriorities, movePriority, toPriorities } from './optimizer.priorities.ts';
import { toTechDepths, toWeight, toWeights } from './optimizer.weights.ts';
import { toDropIndex, toKeyStep } from './priorities/sortable-list/sortable-list.helpers.ts';

const context = toRealContext(toBuild('the-legion', null, []));
const REVERSED = DEFAULT_PRIORITIES.toReversed();
const id = (path: string) => `the-legion/${path}`;

const memoryStorage = () => {
  const values = new Map<string, string>();
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value), values };
};

describe('Weights by priorities (US-010, lot 8)', () => {
  it('should keep the weights of lot 3 exactly with the default order', () => {
    const techDepths = toTechDepths(context);
    const expected = new Map([...context.catalog.values()].map((entity) => [entity.id, toWeight(entity, techDepths)]));

    expect(toWeights(context, DEFAULT_PRIORITIES)).toEqual(expected);
    expect(toWeights(context)).toEqual(expected);
  });

  it('should rank the categories by their order, 4 times apart, the reversed order turning the ranking over', () => {
    const weights = toWeights(context, REVERSED);
    const weightOf = (path: string) => weights.get(id(path)) ?? 0;

    expect(weightOf('unit/legion-labourer')).toBe(1024);
    expect(weightOf('upgrade/battle-frenzy')).toBe(256);
    expect(weightOf('building/garrison-tower')).toBe(64);
    expect(weightOf('unit/legion-labourer')).toBeGreaterThan(weightOf('building/terror-tank'));
    expect(weightOf('unit/thrall')).toBeGreaterThan(weightOf('hero/kraegar'));
    expect(weightOf('hero/kraegar')).toBeGreaterThan(weightOf('building/terror-tank'));
    expect(weightOf('building/barracks')).toBe(0);
  });

  it('should keep the tech depth and Flux bonus within a category, never up to the rank above', () => {
    const weights = toWeights(context, ['low-tech', 'high-tech', 'heroes', 'bases', 'researches', 'harvesters']);
    const weightOf = (path: string) => weights.get(id(path)) ?? 0;

    expect(weightOf('unit/thrall')).toBeGreaterThan(weightOf('unit/scouting-drone'));
    expect(weightOf('building/terror-tank')).toBeGreaterThan(weightOf('unit/mammoth'));
    expect(weightOf('unit/scouting-drone')).toBeGreaterThan(weightOf('building/dreadnought'));
    expect(weightOf('building/dreadnought')).toBeLessThan(2 * 256);
  });
});

describe('Order of the priorities (US-010, lot 8)', () => {
  it('should read each category once in any order, anything else as the default order', () => {
    expect(toPriorities(REVERSED)).toEqual(REVERSED);
    expect(toPriorities(['bases'])).toBe(DEFAULT_PRIORITIES);
    expect(toPriorities([...DEFAULT_PRIORITIES.slice(1), 'bases'])).toBe(DEFAULT_PRIORITIES);
    expect(toPriorities('high-tech')).toBe(DEFAULT_PRIORITIES);
    expect(isDefaultPriorities(DEFAULT_PRIORITIES)).toBe(true);
    expect(isDefaultPriorities(REVERSED)).toBe(false);
  });

  it('should move a category, the others keeping their order, the same list when nothing moves', () => {
    expect(movePriority(DEFAULT_PRIORITIES, 2, 0)).toEqual(['low-tech', 'high-tech', 'heroes', 'bases', 'researches', 'harvesters']);
    expect(movePriority(DEFAULT_PRIORITIES, 0, 9)).toEqual(['heroes', 'low-tech', 'bases', 'researches', 'harvesters', 'high-tech']);
    expect(movePriority(DEFAULT_PRIORITIES, 0, -1)).toBe(DEFAULT_PRIORITIES);
    expect(movePriority(['s4', 's9', 's2'], 2, 0)).toEqual(['s2', 's4', 's9']);
  });

  it('should be kept by the browser, and read back the default order from an odd value', () => {
    const storage = memoryStorage();

    expect(readPriorities(storage)).toBe(DEFAULT_PRIORITIES);
    savePriorities(REVERSED, storage);
    expect(readPriorities(storage)).toEqual(REVERSED);
    storage.setItem(PRIORITIES_KEY, '{not json');
    expect(readPriorities(storage)).toBe(DEFAULT_PRIORITIES);
    storage.setItem(PRIORITIES_KEY, '["bases","bases","bases","bases","bases","bases"]');
    expect(readPriorities(storage)).toBe(DEFAULT_PRIORITIES);
    expect(readPriorities(null)).toBe(DEFAULT_PRIORITIES);
  });

  it('should move one rank with Alt+arrows only, and drop a dragged row under the pointer', () => {
    const rows = [0, 20, 40, 60].map((top) => ({ top, bottom: top + 20 }));

    expect(toKeyStep({ key: 'ArrowUp', altKey: true })).toBe(-1);
    expect(toKeyStep({ key: 'ArrowDown', altKey: true })).toBe(1);
    expect(toKeyStep({ key: 'ArrowDown', altKey: false })).toBeNull();
    expect(toDropIndex(55, rows, 0)).toBe(2);
    expect(toDropIndex(-5, rows, 3)).toBe(0);
    expect(toDropIndex(200, rows, 1)).toBe(3);
  });
});
