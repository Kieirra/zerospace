import { describe, expect, it } from 'vitest';
import { simulateBuild } from '../engine/engine.ts';
import { toXolBuild, toXolContext } from '../engine/engine.wiki-fixtures.ts';
import { toLegendKinds, toTimelineItems } from './timeline.helpers.ts';
import { toProducerLanes } from './timeline.lanes.ts';
import { toClickMarkAt, toContentInset } from './click-wait/click-wait.helpers.ts';
import { toMoltenChipWidthPx } from './timeline-bar/timeline-bar.helpers.ts';
import type { Build } from '../build-order.types.ts';
import type { TimelineItem } from './timeline.types.ts';

// Xol molten forms on the timeline (Mazar 2026-11-21): the form drawn as its unit in lava on the lane of the Molten Core
// it was done in, the unit it made molten outlined in lava, a « Molten unit » legend.
const BUILD = toXolBuild(
  [
    ['the-xol/building/power-core', 0],
    ['the-xol/building/xyther-assembler', 5],
    ['the-xol/building/molten-core', 55],
  ],
  [{ entityId: 'the-xol/unit/xyther' }, { entityId: 'the-xol/unit/xyther' }, { entityId: 'the-xol/upgrade/molten-xyther' }],
);

describe('Timeline: molten forms', () => {
  const context = toXolContext(BUILD);
  const result = simulateBuild(BUILD, context);
  const items = toTimelineItems(result, context.catalog, BUILD);
  const itemOf = (stepUid: string) => items.find((item) => item.stepUid === stepUid && item.occurrence === 0);

  it('should draw the form as a unit in lava on the lane of its Molten Core, the unit it made molten outlined in lava', () => {
    expect(itemOf('u3')).toMatchObject({ shape: 'unit', molten: 'form', moltenOf: 'u1#0', laneId: 'lane:b3' });
    expect(itemOf('u1')?.molten).toBe('unit');
    expect(itemOf('u2')?.molten).toBeUndefined();
  });

  it('should add no lane for the forms: one lane per building', () => {
    const lanes = toProducerLanes(items, result.lanes, { totalSeconds: 300, pixelsPerSecond: 2 });

    expect(lanes.map(({ label }) => label)).toEqual(['World Engine', 'Power Core', 'Xyther Assembler', 'Molten Core']);
  });

  it('should add the molten unit to the legend', () => {
    expect(toLegendKinds(items)).toContain('molten');
  });
});

describe('Timeline: molten order', () => {
  const build = toXolBuild(
    [
      ['the-xol/building/power-core', 0],
      ['the-xol/building/xyther-assembler', 5],
      ['the-xol/building/gyroforge', 5],
      ['the-xol/building/molten-core', 55],
    ],
    [
      { entityId: 'the-xol/unit/roller' },
      { entityId: 'the-xol/unit/xyther' },
      { entityId: 'the-xol/upgrade/molten-xyther' },
      { entityId: 'the-xol/upgrade/molten-roller', at: 110 },
      { entityId: 'the-xol/upgrade/molten-roller', at: 120 },
    ],
  );
  const context = toXolContext(build);
  const items = toTimelineItems(simulateBuild(build, context), context.catalog, build);
  const numbersOf = (stepUid: string) => items.find((item) => item.stepUid === stepUid && item.occurrence === 0)?.moltenNumbers;

  it('should number the forms by start, every unit together, and give each unit the numbers of its forms', () => {
    expect(['u3', 'u4', 'u5'].map(numbersOf)).toEqual([[1], [2], [3]]);
    expect(numbersOf('u2')).toEqual([1]);
    // A pack of 2 Rollers, both made molten.
    expect(numbersOf('u1')).toEqual([2, 3]);
    expect(toLegendKinds(items)).toContain('molten-order');
  });
});

describe('Timeline: molten forms on the lane of their Molten Core', () => {
  const build = toXolBuild(
    [
      ['the-xol/building/power-core', 0],
      ['the-xol/building/gyroforge', 5],
      ['the-xol/building/molten-core', 55],
    ],
    // Two packs of 2 Rollers, 50 energy each: two forms at once, the third one waits for 50 energy (Mazar 2026-12-02).
    [
      { entityId: 'the-xol/unit/roller' },
      { entityId: 'the-xol/unit/roller' },
      { entityId: 'the-xol/upgrade/molten-roller' },
      { entityId: 'the-xol/upgrade/molten-roller' },
      { entityId: 'the-xol/upgrade/molten-roller' },
    ],
  );
  const forms = toFormsOf(build).filter(({ laneId }) => laneId === 'lane:b3');

  it('should keep the forms on the row of the Molten Core, the forms of the same second side by side', () => {
    expect(toFormsOf(build, 'lane:b3').rowCount).toBe(1);
    expect(forms.map(({ row, startAt, shiftPx }) => [row, startAt, shiftPx ?? 0])).toEqual([
      [0, 95, 0],
      [0, 95, 42],
      // 3 energy every 3 s from 1:35: 51 again at 2:26.
      [0, 146, 0],
    ]);
  });
});

const SCALE = { totalSeconds: 300, pixelsPerSecond: 2 };

// Lanes of a Xol build at 2 px/s: the forms on the lane `laneId`, and its row count.
function toFormsOf(build: Build): TimelineItem[];
function toFormsOf(build: Build, laneId: string): { rowCount: number; forms: TimelineItem[] };
function toFormsOf(build: Build, laneId?: string) {
  const context = toXolContext(build);
  const result = simulateBuild(build, context);
  const lanes = toProducerLanes(toTimelineItems(result, context.catalog, build), result.lanes, SCALE);
  const forms = lanes.flatMap(({ items }) => items.filter(({ molten }) => molten === 'form'));
  if (laneId === undefined) return forms;
  const lane = lanes.find(({ id }) => id === laneId);
  return { rowCount: lane?.rowCount ?? 0, forms: forms.filter((form) => form.laneId === laneId) };
}

// Left and right of a form chip as drawn (TimelineBar), in pixels.
const toChipSpan = (form: TimelineItem) => {
  const startAt = form.startAt ?? 0;
  const left = startAt * SCALE.pixelsPerSecond + (form.shiftPx ?? 0);
  const inset = toContentInset(form, toClickMarkAt(form), SCALE);
  return { left, right: left + toMoltenChipWidthPx((form.endAt ?? startAt) - startAt, inset, SCALE.pixelsPerSecond) };
};

describe('Timeline: molten forms placed apart', () => {
  it('should give the forms that never start rows of their own, not the chip of the form that started', () => {
    const build = toXolBuild(
      [
        ['the-xol/building/power-core', 0],
        ['the-xol/building/xyther-assembler', 5],
        ['the-xol/building/molten-core', 55],
      ],
      [
        { entityId: 'the-xol/unit/xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther' },
      ],
    );
    const { forms } = toFormsOf(build, 'lane:b3');
    const started = forms.filter(({ startAt }) => startAt !== null);
    const waiting = forms.filter(({ startAt }) => startAt === null);

    expect(started).toHaveLength(1);
    expect(waiting).toHaveLength(2);
    expect(waiting.every(({ row }) => row >= 1)).toBe(true);
    expect(new Set(waiting.map(({ row }) => row)).size).toBe(2);
  });

  it('should draw a form without a Molten Core at its time, on the lane of its unit', () => {
    const build = toXolBuild(
      [
        ['the-xol/building/power-core', 0],
        ['the-xol/building/xyther-assembler', 5],
      ],
      [
        { entityId: 'the-xol/unit/xyther' },
        { entityId: 'the-xol/unit/xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther' },
      ],
    );

    expect(toFormsOf(build).map(({ shiftPx }) => shiftPx ?? 0)).toEqual([0, 0]);
  });

  it('should never let a form with a time cover the next one', () => {
    const build = toXolBuild(
      [
        ['the-xol/building/power-core', 0],
        ['the-xol/building/xyther-assembler', 5],
        ['the-xol/building/molten-core', 55],
      ],
      [
        { entityId: 'the-xol/unit/xyther' },
        { entityId: 'the-xol/unit/xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther', at: 93 },
        { entityId: 'the-xol/upgrade/molten-xyther', at: 93 },
      ],
    );
    const [first, second] = toFormsOf(build, 'lane:b3').forms.map(toChipSpan);

    expect(second.left).toBeGreaterThanOrEqual(first.right);
  });
});

describe('Timeline: molten form pinned on a lane that is no Molten Core', () => {
  it('should draw it on a Molten Core lane, never on the lane it was pinned on by mistake', () => {
    const build = toXolBuild(
      [
        ['the-xol/building/power-core', 0],
        ['the-xol/building/xyther-assembler', 5],
        ['the-xol/building/molten-core', 55],
      ],
      [{ entityId: 'the-xol/upgrade/molten-xyther', producerUid: 'b2' }],
    );

    expect(toFormsOf(build).map(({ laneId }) => laneId)).toEqual(['lane:b3']);
  });
});

describe('Timeline: no wait drawn for a molten form', () => {
  // Mazar 2026-12-02: a molten form goes when its unit and the energy are there; no dotted wait, no « +0:51 ».
  it('should draw no click mark nor wait for a form that waits for the energy, even one with a time', () => {
    const build = toXolBuild(
      [
        ['the-xol/building/power-core', 0],
        ['the-xol/building/xyther-assembler', 5],
        ['the-xol/building/molten-core', 55],
      ],
      [
        { entityId: 'the-xol/unit/xyther' },
        { entityId: 'the-xol/unit/xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther' },
        { entityId: 'the-xol/upgrade/molten-xyther', at: 100 },
      ],
    );
    const forms = toFormsOf(build);

    expect(forms.map(({ startAt, clickAt }) => (startAt ?? 0) - (clickAt ?? 0))).toEqual([0, expect.any(Number)]);
    expect(forms[1].startAt).toBeGreaterThan(forms[1].clickAt ?? 0);
    expect(forms.map((form) => [toClickMarkAt(form), form.waitLabel])).toEqual([
      [null, null],
      [null, null],
    ]);
  });
});
