import { describe, expect, it } from 'vitest';
import { toTooltipPosition } from './optimize-button-tooltip.helpers.ts';

describe('Optimize button tooltip (US-010)', () => {
  it('should sit under the button, its right edge on the right edge of the button', () => {
    expect(toTooltipPosition({ right: 1200, bottom: 100 })).toEqual({ left: 1200, top: 106, maxWidth: 288 });
  });

  it('should keep 8 px from the left edge of the screen', () => {
    expect(toTooltipPosition({ right: 200, bottom: 100 })).toEqual({ left: 200, top: 106, maxWidth: 192 });
  });
});
