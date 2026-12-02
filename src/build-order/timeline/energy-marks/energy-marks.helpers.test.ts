import { describe, expect, it } from 'vitest';
import { toEnergyMarks, toEnergyMarkTitle, toEnergyNote } from './energy-marks.helpers.ts';

// Molten Core energy marks (Mazar 2026-11-21), on the principle of the mercenary slots.
const gauge = (values: [number, number][]) => ({
  max: 100,
  points: values.map(([t, value]) => ({ t, value })),
});

describe('Molten Core energy marks', () => {
  it('should mark the end of construction, full, and never a spend', () => {
    const marks = toEnergyMarks(gauge([[95, 100], [120, 0], [150, 50]]));

    expect(marks).toEqual([
      { t: 95, value: 100, max: 100 },
      { t: 150, value: 50, max: 100 },
    ]);
    expect(toEnergyMarkTitle(marks[0], '1:35')).toBe('Molten Core energy 1:35 · 100/100');
  });

  it('should read the energy left at the end of the build', () => {
    expect(toEnergyNote(gauge([[95, 100]]))).toEqual({ text: 'energy 100/100', tone: 'muted' });
    expect(toEnergyNote(gauge([[95, 100], [120, 50]]))).toEqual({ text: 'energy 50/100', tone: 'muted' });
  });

  it('should mark each step of 50 the recharge passes, never a gain within a step', () => {
    expect(toEnergyMarks(gauge([[95, 100], [120, 0], [150, 47], [153, 50], [156, 53]])).map(({ t }) => t)).toEqual([95, 153]);
  });
});
