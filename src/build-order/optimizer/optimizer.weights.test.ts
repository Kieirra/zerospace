import { describe, expect, it } from 'vitest';
import { toBuild, toRealContext } from '../engine/engine.wiki-fixtures.ts';
import { BASE_WEIGHT, HARVESTER_WEIGHT, RESEARCH_WEIGHT } from './optimizer.constants.ts';
import { toWeights } from './optimizer.weights.ts';

const weights = toWeights(toRealContext(toBuild('the-legion', null, [])));
const weightOf = (id: string) => weights.get(`the-legion/${id}`);

describe('Weights of the score (US-010)', () => {
  it('should weigh a Thrall 30 (Barracks, depth 1, no Flux) and a Terror Tank 51.5 (depth 3, 150 Flux)', () => {
    expect(weightOf('unit/thrall')).toBe(30);
    expect(weightOf('building/terror-tank')).toBe(51.5);
  });

  it('should weigh a unit over a base, a base over a research, and a research and a harvester alike', () => {
    expect(weightOf('unit/steelsworn')).toBeGreaterThan(BASE_WEIGHT);
    expect(weightOf('building/garrison-tower')).toBe(BASE_WEIGHT);
    expect(weightOf('upgrade/battle-frenzy')).toBe(RESEARCH_WEIGHT);
    expect(weightOf('unit/legion-labourer')).toBe(HARVESTER_WEIGHT);
  });

  // A goal of the player Rework once delayed from 5:47 to 10:15 for free (Mazar 2026-12-02).
  it('should weigh a turret as a research, in the default order and ranked', () => {
    const ranked = toWeights(toRealContext(toBuild('the-legion', null, [])), ['researches', 'high-tech', 'heroes', 'low-tech', 'bases', 'harvesters']);

    expect(weightOf('upgrade/gatling-gun')).toBe(RESEARCH_WEIGHT);
    expect(ranked.get('the-legion/upgrade/gatling-gun')).toBe(ranked.get('the-legion/upgrade/battle-frenzy'));
    expect(ranked.get('the-legion/upgrade/gatling-gun')).toBeGreaterThan(0);
  });

  it('should give no weight to the means: buildings and supply buildings', () => {
    expect(weightOf('building/barracks')).toBe(0);
    expect(weightOf('building/idal-conduit')).toBe(0);
  });
});
