import { describe, expect, it } from 'vitest';
import { toTargetCommand } from './step-menu.helpers.ts';

describe('toTargetCommand (US-010, lot 8)', () => {
  it('should prioritize the right-clicked step alone, never the rest of the selection', () => {
    expect(toTargetCommand('s3', new Set())).toEqual({ uids: ['s3'], isTarget: true });
  });

  it('should unprioritize the right-clicked step when it is prioritized, whatever the other steps', () => {
    expect(toTargetCommand('s3', new Set(['s3']))).toEqual({ uids: ['s3'], isTarget: false });
    expect(toTargetCommand('s1', new Set(['s3']))).toEqual({ uids: ['s1'], isTarget: true });
  });
});
