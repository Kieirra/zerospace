import { describe, expect, it } from 'vitest';
import { REPLICATE_UID } from '../build-order.types.ts';
import { known, unknown } from './engine.fixtures.ts';
import { createSimulationContext, simulateBuild } from './engine.ts';
import { getCatalog, toBuild, toXolBuild, toXolContext } from './engine.wiki-fixtures.ts';
import type { Build, TimedStep } from '../build-order.types.ts';
import type { SimulationResult } from './engine.types.ts';

// Upgrades done on a unit (Mazar 2026-11-21): Legion turrets on the lane of their Terror Tank or Dreadnought, Xol molten
// forms marking one unit.
const LEGION = (path: string) => `the-legion/${path}`;
const XOL = (path: string) => `the-xol/${path}`;

// Barracks b1, Citadel b2, Terror Tower b3, then the units with turrets from b4.
const LEGION_TIMED: [string, number][] = [
  [LEGION('building/barracks'), 0],
  [LEGION('building/citadel'), 40],
  [LEGION('building/terror-tower'), 90],
];

const legionBuild = (units: [string, number][], turrets: Omit<TimedStep, 'uid'>[]): Build => {
  const base = toBuild('the-legion', null, [...LEGION_TIMED, ...units]);
  const offset = base.timed.length;
  return { ...base, timed: [...base.timed, ...turrets.map((step, index) => ({ uid: `b${offset + index + 1}`, ...step }))] };
};

const turret = (slug: string, at: number, producerUid?: string) => ({
  entityId: LEGION(`upgrade/${slug}`),
  at,
  ...(producerUid === undefined ? {} : { producerUid }),
});

// A full bank and the supply left unchecked: the turret rules alone.
const simulateLegion = (build: Build) => {
  const context = createSimulationContext(build, getCatalog('the-legion'), null);
  return simulateBuild(build, {
    ...context,
    values: { ...context.values, startingHexite: known(5000), startingFlux: known(5000), startingSupply: unknown() },
  });
};

const orderOf = (result: SimulationResult, stepUid: string) => {
  const order = result.orders.find((timing) => timing.stepUid === stepUid && timing.occurrence === 0);
  if (!order) throw new Error(`No order ${stepUid}`);
  return order;
};

const readyAt = (result: SimulationResult, laneId: string) => result.lanes.find(({ id }) => id === laneId)?.readyAt;

const errorsOf = (result: SimulationResult, stepUid: string) =>
  result.steps.find((step) => step.stepUid === stepUid)?.diagnostics.filter(({ severity }) => severity === 'error') ?? [];

describe('Legion turrets', () => {
  it('should install a turret on its Terror Tank once ready, on its lane: 100 Flux, 20 s', () => {
    const result = simulateLegion(legionBuild([[LEGION('building/terror-tank'), 150]], [turret('flame-turret', 150)]));
    const flame = orderOf(result, 'b5');
    const tankReady = readyAt(result, 'lane:b4') ?? 0;
    const flux = (second: number) => result.samples.find(({ t }) => t === second)?.flux ?? 0;

    expect(flame.laneId).toBe('lane:b4');
    expect(flame.startAt).toBe(tankReady);
    expect(flame.endAt).toBe(tankReady + 20);
    expect(flux(tankReady + 1) - flux(tankReady - 1)).toBe(-100);
    expect(errorsOf(result, 'b5')).toEqual([]);
  });

  it('should install the turrets of one unit in parallel (Mazar 2026-11-21)', () => {
    const result = simulateLegion(
      legionBuild(
        [[LEGION('building/terror-tank'), 150]],
        ['flame-turret', 'gatling-gun', 'shield-generator', 'pulseforge-accelerator'].map((slug) => turret(slug, 150)),
      ),
    );
    const tankReady = readyAt(result, 'lane:b4');

    expect(['b5', 'b6', 'b7', 'b8'].map((uid) => orderOf(result, uid).startAt)).toEqual([tankReady, tankReady, tankReady, tankReady]);
  });

  it('should take 4 turrets on a Terror Tank and 2 on a Dreadnought, the same one several times, and never start the next', () => {
    const tank = legionBuild(
      [[LEGION('building/terror-tank'), 150]],
      ['flame-turret', 'flame-turret', 'gatling-gun', 'shield-generator', 'pulseforge-accelerator'].map((slug) => turret(slug, 150)),
    );
    const dreadnought = legionBuild(
      [[LEGION('building/dreadnought'), 150]],
      ['bomb-bay', 'bomb-bay', 'command-module'].map((slug) => turret(slug, 150)),
    );
    const tankResult = simulateLegion(tank);
    const dreadnoughtResult = simulateLegion(dreadnought);

    expect(['b5', 'b6', 'b7', 'b8'].map((uid) => errorsOf(tankResult, uid))).toEqual([[], [], [], []]);
    expect(errorsOf(tankResult, 'b9').map(({ code }) => code)).toEqual(['turret-slots']);
    expect(errorsOf(dreadnoughtResult, 'b7').map(({ message }) => message)).toEqual([
      'Turret limit reached: 1 Dreadnought × 2 turrets, no place left for this one.',
    ]);
    // Kept in the build, on the lane of its unit: it can be seen and removed.
    expect(orderOf(dreadnoughtResult, 'b7')).toMatchObject({ startAt: null, endAt: null });
  });

  it('should fill the first Terror Tank in Auto, 4 at most, then the next, and keep a pinned one on its tank', () => {
    const result = simulateLegion(
      legionBuild(
        [
          [LEGION('building/terror-tank'), 150],
          [LEGION('building/terror-tank'), 150],
        ],
        [...Array.from({ length: 5 }, () => turret('flame-turret', 150)), turret('gatling-gun', 150, 'b5')],
      ),
    );

    const lanes = ['b6', 'b7', 'b8', 'b9', 'b10', 'b11'].map((uid) => orderOf(result, uid).laneId);

    expect(lanes).toEqual(['lane:b4', 'lane:b4', 'lane:b4', 'lane:b4', 'lane:b5', 'lane:b5']);
  });

  it('should tell the places taken on the lane of each unit, none on a lane without turrets', () => {
    const result = simulateLegion(
      legionBuild(
        [
          [LEGION('building/terror-tank'), 150],
          [LEGION('building/dreadnought'), 150],
        ],
        [turret('flame-turret', 150), turret('gatling-gun', 150), turret('bomb-bay', 150)],
      ),
    );
    const turretsOf = (laneId: string) => result.lanes.find(({ id }) => id === laneId)?.turrets;

    expect(turretsOf('lane:b4')).toEqual({ count: 2, max: 4 });
    expect(turretsOf('lane:b5')).toEqual({ count: 1, max: 2 });
    expect(turretsOf('lane:b1')).toBeUndefined();
  });

  describe('places of each unit', () => {
    const TWO_TANKS: [string, number][] = [
      [LEGION('building/terror-tank'), 150],
      [LEGION('building/terror-tank'), 150],
    ];

    it('should count no place for a turret beyond the places of its pinned unit: the turrets in Auto still go on the free one', () => {
      const pinned = Array.from({ length: 5 }, () => turret('flame-turret', 150, 'b4'));
      const auto = [400, 430, 460, 490].map((at) => turret('flame-turret', at));
      const result = simulateLegion(legionBuild(TWO_TANKS, [...pinned, ...auto]));

      expect(errorsOf(result, 'b10').map(({ code }) => code)).toEqual(['turret-slots']);
      expect(['b11', 'b12', 'b13', 'b14'].map((uid) => [orderOf(result, uid).laneId, errorsOf(result, uid)])).toEqual(
        Array.from({ length: 4 }, () => ['lane:b5', []]),
      );
    });

    it('should tell a turret pinned on a unit the turrets in Auto filled first that its unit is full', () => {
      const auto = [300, 330, 360, 390].map((at) => turret('flame-turret', at));
      const result = simulateLegion(legionBuild(TWO_TANKS, [...auto, turret('gatling-gun', 500, 'b4')]));

      expect(['b6', 'b7', 'b8', 'b9'].map((uid) => orderOf(result, uid).laneId)).toEqual(Array.from({ length: 4 }, () => 'lane:b4'));
      expect(errorsOf(result, 'b10').map(({ code }) => code)).toEqual(['turret-slots']);
      expect(orderOf(result, 'b10').laneId).toBe('lane:b4');
      expect(result.lanes.find(({ id }) => id === 'lane:b4')?.turrets).toEqual({ count: 4, max: 4 });
    });

    it('should still give its places to the turrets in Auto when a turret pinned on a unit the Auto filled never starts', () => {
      const first = [300, 330, 360, 390].map((at) => turret('flame-turret', at));
      const later = [600, 630, 660, 690].map((at) => turret('flame-turret', at));
      const result = simulateLegion(legionBuild(TWO_TANKS, [...first, turret('gatling-gun', 500, 'b4'), ...later]));

      expect(errorsOf(result, 'b10').map(({ message }) => message)).toEqual(['Terror Tank #1 is full (4/4).']);
      expect(['b11', 'b12', 'b13', 'b14'].map((uid) => [orderOf(result, uid).laneId, errorsOf(result, uid)])).toEqual(
        Array.from({ length: 4 }, () => ['lane:b5', []]),
      );
    });

    it('should tell a turret in Auto the limit once every unit of the build is full', () => {
      const auto = [300, 310, 320, 330, 340, 350, 360, 370, 380].map((at) => turret('flame-turret', at));
      const result = simulateLegion(legionBuild(TWO_TANKS, auto));

      expect(errorsOf(result, 'b14').map(({ message }) => message)).toEqual(['Turret limit reached: 2 Terror Tank × 4 turrets, no place left for this one.']);
      expect(errorsOf(result, 'b13')).toEqual([]);
    });

    it('should tell a turret pinned on a full unit the places of that unit, not of the whole build (Mazar 2026-12-02)', () => {
      const result = simulateLegion(legionBuild(TWO_TANKS, Array.from({ length: 5 }, () => turret('flame-turret', 150, 'b4'))));

      expect(errorsOf(result, 'b10').map(({ message }) => message)).toEqual(['Terror Tank #1 is full (4/4).']);
    });
  });

  it('should tell a turret without its unit in the build', () => {
    const result = simulateLegion(legionBuild([], [turret('bomb-bay', 150)]));

    expect(errorsOf(result, 'b4').map(({ message }) => message)).toEqual(['No Dreadnought to install it on.']);
  });
});

// Power Core b1, the producers b2 to b4, Molten Core b5 (ready 1:35).
const XOL_TIMED: [string, number][] = [
  [XOL('building/power-core'), 0],
  [XOL('building/gyroforge'), 5],
  [XOL('building/xyther-assembler'), 5],
  [XOL('building/spectral-foundry'), 5],
  [XOL('building/molten-core'), 55],
];

const simulateXol = (build: Build) => simulateBuild(build, toXolContext(build));

describe('Xol molten forms', () => {
  it('should mark the oldest finished Xyther once the Molten Core is ready, free, for 3 s, on its lane', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
    ]);
    const result = simulateXol(build);
    const molten = orderOf(result, 'u3');
    const first = orderOf(result, 'u1');

    expect(molten.startAt).toBe(95);
    expect(molten.endAt).toBe(98);
    expect(molten.laneId).toBe(first.laneId);
    expect(molten.inputs).toEqual([expect.objectContaining({ stepUid: 'u1', count: 1 })]);
    expect(first.moltenBy).toEqual([{ stepUid: 'u3', startAt: 95, count: 1 }]);
    expect(orderOf(result, 'u2').moltenBy).toBeUndefined();
    expect(result.samples.find(({ t }) => t === 95)?.flux).toBe(result.samples.find(({ t }) => t === 94)?.flux);
  });

  it('should be done in the first finished Molten Core, in lane order', () => {
    const build = toXolBuild([...XOL_TIMED, [XOL('building/molten-core'), 20]], [{ entityId: XOL('unit/xyther') }, { entityId: XOL('upgrade/molten-xyther') }]);
    const result = simulateXol(build);

    // The second Molten Core (b6, clicked 0:20) is finished first, before the Xyther.
    expect(orderOf(result, 'u2').siteLaneId).toBe('lane:b6');
  });

  // Recharge observed by Mazar (2026-12-02): 3 every 3 s from the form that took the full Molten Core below 100 (1:35,
  // as soon as it is finished), 0 left after it: 100 again after 34 gains, at 1:35 + 102 s.
  it('should make a form wait for the Molten Core energy, 3 every 3 s', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u3').startAt).toBe(95);
    expect(orderOf(result, 'u4').startAt).toBe(197);
    expect(orderOf(result, 'u4').waits.energy).toBe(102);
    expect(result.diagnostics.filter(({ code }) => code.startsWith('molten-energy'))).toEqual([]);
    expect(result.lanes.find(({ id }) => id === 'lane:b5')?.energy?.points.slice(0, 3)).toEqual([
      { t: 95, value: 100 },
      { t: 95, value: 0 },
      { t: 98, value: 3 },
    ]);
  });

  // A unit step a form is linked to keeps its units for it (Mazar 2026-12-02), whatever the order of the steps.
  it('should leave the unit of a linked form to it: an Auto form takes another one', () => {
    const build = toXolBuild([...XOL_TIMED, [XOL('building/molten-core'), 55]], [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('upgrade/molten-xyther'), producerUid: 'b6', unitUid: 'u1' },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u3').inputs).toEqual([expect.objectContaining({ stepUid: 'u2' })]);
    expect(orderOf(result, 'u4').inputs).toEqual([expect.objectContaining({ stepUid: 'u1' })]);
    expect(orderOf(result, 'u4').startAt).toBe(95);
  });

  it('should leave the unit of a linked form to it: a merge takes the others', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther'), producerUid: 'b5', unitUid: 'u1', at: 130 },
      { entityId: XOL('unit/defiant'), at: 130 },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u5').inputs?.map(({ stepUid }) => stepUid)).toEqual(['u2', 'u3']);
    expect(orderOf(result, 'u4').inputs).toEqual([expect.objectContaining({ stepUid: 'u1' })]);
    expect(orderOf(result, 'u4').startAt).toBe(130);
  });

  it('should still give the unit of a linked form to a merge when no other one is free', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther'), producerUid: 'b5', unitUid: 'u1', at: 200 },
      { entityId: XOL('unit/defiant'), at: 130 },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u4').startAt).toBe(130);
    expect(orderOf(result, 'u3').startAt).toBeNull();
  });

  it('should never merge a molten unit: a Defiant waits for 2 Xyther not molten', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('unit/defiant'), at: 120 },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u3').inputs).toEqual([expect.objectContaining({ stepUid: 'u1' })]);
    expect(orderOf(result, 'u4').startAt).toBeNull();
    expect(errorsOf(result, 'u4').map(({ message }) => message)).toEqual(['Never starts: 1 Xyther missing (1 turned Molten).']);
  });

  it('should copy a molten unit with Replicate for twice the top bar energy', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 120 },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u3').startAt).toBe(120);
    expect(orderOf(result, 'u3').energy).toBe(12);
    expect(result.diagnostics.find(({ code }) => code === 'energy-not-checked')?.message).toBe('Top bar energy not checked: 12 spent by Replicate.');
  });

  it('should make the copy of a molten unit molten too: never merged', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 120 },
      { entityId: XOL('unit/xyther'), at: 200 },
      { entityId: XOL('unit/defiant'), at: 200 },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u3').moltenBy).toEqual([{ stepUid: 'u2', startAt: 95, count: 1 }]);
    expect(orderOf(result, 'u5').startAt).toBeNull();
    expect(errorsOf(result, 'u5').map(({ message }) => message)).toEqual(['Never starts: 1 Xyther missing (1 turned Molten).']);
  });

  it('should make the copy normal when its unit turns molten during the copy (Mazar 2026-12-02)', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 120 },
      { entityId: XOL('upgrade/molten-xyther'), at: 121 },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u3').startAt).toBe(121);
    expect(orderOf(result, 'u3').inputs).toEqual([expect.objectContaining({ stepUid: 'u1' })]);
    expect(orderOf(result, 'u2').energy).toBe(6);
    expect(orderOf(result, 'u2').moltenBy).toBeUndefined();
  });

  it('should copy the molten unit when the copy is set to Molten, for twice the energy (Mazar 2026-12-02)', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 120, copyMolten: true },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u4').startAt).toBe(120);
    expect(orderOf(result, 'u4').energy).toBe(12);
    expect(orderOf(result, 'u4').laneId).toBe(orderOf(result, 'u1').laneId);
  });

  it('should make a copy set to Molten wait for a molten unit out of the Molten Core, and tell it never comes', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 60, copyMolten: true },
      { entityId: XOL('upgrade/molten-xyther') },
    ]);
    const lone = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 60, copyMolten: true },
    ]);

    expect(orderOf(simulateXol(build), 'u2').startAt).toBe(orderOf(simulateXol(build), 'u3').endAt);
    expect(errorsOf(simulateXol(lone), 'u2').map(({ message }) => message)).toEqual(['Never starts: no Molten Xyther to replicate.']);
  });

  it('should make a copy wait while its only Xyther is in the Molten Core, then copy it molten', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 96 },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u2')).toMatchObject({ startAt: 95, endAt: 98 });
    expect(orderOf(result, 'u3')).toMatchObject({ startAt: 98, energy: 12 });
  });

  it('should copy a Xyther not molten first, for its base energy', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('unit/xyther'), producerUid: REPLICATE_UID, at: 120 },
    ]);

    expect(orderOf(simulateXol(build), 'u4').energy).toBe(6);
  });

  it('should spend the energy of each Molten Core: a form goes to the next one with enough energy left', () => {
    const build = toXolBuild(
      [...XOL_TIMED, [XOL('building/molten-core'), 60]],
      [
        { entityId: XOL('unit/xyther') },
        { entityId: XOL('unit/xyther') },
        { entityId: XOL('unit/xyther') },
        { entityId: XOL('upgrade/molten-xyther'), at: 120 },
        { entityId: XOL('upgrade/molten-xyther'), at: 130 },
        { entityId: XOL('upgrade/molten-xyther'), at: 140 },
      ],
    );
    const result = simulateXol(build);

    // The third waits for the first Molten Core full again: emptied at 2:00, it gains 3 every 3 s from 2:03, 34 times.
    expect(['u4', 'u5', 'u6'].map((uid) => orderOf(result, uid).siteLaneId)).toEqual(['lane:b5', 'lane:b6', 'lane:b5']);
    expect(orderOf(result, 'u6').startAt).toBe(222);
    expect(errorsOf(result, 'u6')).toEqual([]);
    expect(result.steps.find(({ stepUid }) => stepUid === 'u6')?.diagnostics).toEqual([]);
  });

  it('should be done in its pinned Molten Core, once that one is finished, whatever the energy of the others', () => {
    const build = toXolBuild(
      [...XOL_TIMED, [XOL('building/molten-core'), 60]],
      [{ entityId: XOL('unit/xyther') }, { entityId: XOL('upgrade/molten-xyther'), producerUid: 'b6' }],
    );
    const result = simulateXol(build);
    const second = result.lanes.find(({ id }) => id === 'lane:b6');

    expect(orderOf(result, 'u2')).toMatchObject({ siteLaneId: 'lane:b6', startAt: second?.readyAt });
    expect(second?.readyAt).toBeGreaterThan(result.lanes.find(({ id }) => id === 'lane:b5')?.readyAt ?? Infinity);
    expect(result.lanes.find(({ id }) => id === 'lane:b5')?.energy?.points.at(-1)?.value).toBe(100);
  });

  it('should go back to Auto, with an error, when pinned on a building that is no Molten Core', () => {
    const build = toXolBuild(XOL_TIMED, [{ entityId: XOL('unit/xyther') }, { entityId: XOL('upgrade/molten-xyther'), producerUid: 'b4' }]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u2').siteLaneId).toBe('lane:b5');
    expect(errorsOf(result, 'u2').map(({ code }) => code)).toEqual(['wrong-producer']);
  });

  it('should wait for a finished unit: only a unit already made walks into the Molten Core', () => {
    const build = toXolBuild(XOL_TIMED, [{ entityId: XOL('unit/xyther'), at: 120 }, { entityId: XOL('upgrade/molten-xyther') }]);
    const result = simulateXol(build);
    const unit = orderOf(result, 'u1');

    expect(unit.endAt).toBe(120);
    expect(orderOf(result, 'u2').startAt).toBe(120);
    expect(unit.moltenBy).toEqual([{ stepUid: 'u2', startAt: 120, count: 1 }]);
  });

  it('should never make molten a unit twice, and tell why', () => {
    const build = toXolBuild(XOL_TIMED, [
      { entityId: XOL('unit/xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
      { entityId: XOL('upgrade/molten-xyther') },
    ]);
    const result = simulateXol(build);

    expect(orderOf(result, 'u3').startAt).toBeNull();
    expect(errorsOf(result, 'u3').map(({ message }) => message)).toEqual(['Never starts: no Xyther left to make molten.']);
  });

  it('should require the Molten Core', () => {
    const result = simulateXol(toXolBuild(XOL_TIMED.slice(0, -1), [{ entityId: XOL('unit/xyther') }, { entityId: XOL('upgrade/molten-xyther') }]));

    expect(errorsOf(result, 'u2').map(({ code }) => code)).toContain('missing-requirement');
  });
});
