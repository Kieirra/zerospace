import { describe, expect, it } from 'vitest';
import { HORIZON_SECONDS } from './engine.constants.ts';
import { simulateForScore } from './engine.fitness.ts';
import { simulateReal, toBuild, toRealContext } from './engine.wiki-fixtures.ts';

const times = <T,>(count: number, value: T) => Array<T>(count).fill(value);

// The openings of `engine.factions.test.ts`.
const OPENINGS: Record<string, { timed: [string, number][]; queued: string[] }> = {
  protectorate: {
    timed: [
      ['protectorate/building/supply-platform', 0],
      ['protectorate/building/barracks', 15],
      ['protectorate/building/research-lab', 55],
      ['protectorate/upgrade/longshot-calibration', 80],
      ['protectorate/upgrade/operating-tower-turret', 90],
      ['protectorate/building/operating-tower', 100],
    ],
    queued: [...times(4, 'protectorate/unit/prospector'), ...times(2, 'protectorate/unit/commando'), ...times(2, 'protectorate/unit/sentinel')],
  },
  grell: {
    timed: [
      ['grell/building/nourishing-pod', 0],
      ['grell/building/broodwomb', 15],
      ['grell/building/young-canopy', 80],
      ['grell/upgrade/extensor-adaptation', 110],
    ],
    queued: [...times(4, 'grell/unit/gatherer'), ...times(4, 'grell/unit/stinger'), ...times(3, 'grell/unit/lasher')],
  },
  'the-xol': {
    timed: [
      ['the-xol/building/power-core', 0],
      ['the-xol/building/xyther-assembler', 5],
      ['the-xol/building/gyroforge', 30],
      ['the-xol/building/molten-core', 90],
    ],
    queued: [...times(2, 'the-xol/unit/xol-harvester'), ...times(3, 'the-xol/unit/xyther'), ...times(2, 'the-xol/unit/xol-harvester')],
  },
  'the-legion': {
    timed: [
      ['the-legion/building/idal-conduit', 20],
      ['the-legion/building/barracks', 35],
      ['the-legion/building/bestiary', 40],
      ['the-legion/building/citadel', 90],
      ['the-legion/upgrade/battle-frenzy', 140],
    ],
    queued: [...times(6, 'the-legion/unit/legion-labourer'), ...times(4, 'the-legion/unit/thrall'), ...times(2, 'the-legion/unit/exalted')],
  },
};

describe('Simulation for the score on the real data (US-010)', () => {
  it.each(Object.entries(OPENINGS))('should end every order of %s at the tick of simulateBuild', (factionId, { timed, queued }) => {
    const build = toBuild(factionId, null, timed, queued);
    const context = toRealContext(build);
    const expected = simulateReal(build, context);

    const run = simulateForScore(build, context, { cutoffSeconds: HORIZON_SECONDS });

    expect(run.isValid).toBe(true);
    expect(run.endTime).toBe(expected.endTime);
    expect(run.orders).toHaveLength(expected.orders.length);
    for (const order of run.orders) {
      const timing = expected.orders.find(({ stepUid, occurrence }) => stepUid === order.stepUid && occurrence === order.occurrence);
      expect(order.endAt).toBe(timing?.endAt);
      expect(order.clickAt).toBe(timing?.clickAt);
    }
  });
});
