import { describe, expect, it } from 'vitest';
import { createRandom, hashSeed } from './optimizer.random.ts';

describe('Seeded random numbers (US-010)', () => {
  it('should give the same numbers for the same seed, others for another seed', () => {
    const draw = (seed: number) => {
      const random = createRandom(seed);
      return Array.from({ length: 5 }, () => random.next());
    };

    expect(draw(1)).toEqual(draw(1));
    expect(draw(1)).not.toEqual(draw(2));
  });

  it('should stay in its bounds', () => {
    const random = createRandom(42);
    const draws = Array.from({ length: 500 }, () => [random.next(), random.int(7), random.pick(['a', 'b'])] as const);

    expect(draws.every(([value, int, item]) => value >= 0 && value < 1 && int >= 0 && int < 7 && ['a', 'b'].includes(item))).toBe(true);
  });

  it('should hash a link into a stable 32 bits seed', () => {
    expect(hashSeed('3.abc')).toBe(hashSeed('3.abc'));
    expect(hashSeed('3.abc')).not.toBe(hashSeed('3.abd'));
    expect(hashSeed('3.abc')).toBeGreaterThanOrEqual(0);
    expect(hashSeed('3.abc')).toBeLessThan(2 ** 32);
  });
});
