import { describe, expect, it } from 'vitest';
import { SENTINEL, build } from '../../engine/engine.fixtures.ts';
import { simulateBuild } from '../../engine/engine.ts';
import { OPENING, TALENT, toTestProblem } from '../optimizer.test-fixtures.ts';
import { toOptimizeDisabledReason } from './optimize-button.helpers.ts';
import type { Build } from '../../build-order.types.ts';

const { context } = toTestProblem();
const reasonOf = (value: Build) => toOptimizeDisabledReason(value, simulateBuild(value, context), context.catalog);

describe('Optimize button (US-010)', () => {
  it('should be off on an empty build', () => {
    expect(reasonOf(build([]))).toBe('Empty build.');
  });

  it('should be off when a step is in error', () => {
    expect(reasonOf(build([], [{ uid: 's1', entityId: SENTINEL.id }]))).toBe('Steps in error.');
  });

  it('should be off when only talents and events are in the build', () => {
    expect(reasonOf(build([{ uid: 's1', entityId: TALENT.id, at: 30 }]))).toBe('No step to optimize.');
  });

  it('should be on for a build with steps that move', () => {
    expect(reasonOf(OPENING)).toBeNull();
  });
});
