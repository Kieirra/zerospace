const GAP_PX = 6;
const EDGE_PX = 8;
const MAX_WIDTH_PX = 288;

// Under the button, right edges aligned: the buttons sit at the top right of the timeline. Narrower rather than past the
// left edge of the screen.
export const toTooltipPosition = (anchor: Pick<DOMRect, 'right' | 'bottom'>) => ({
  left: anchor.right,
  top: anchor.bottom + GAP_PX,
  maxWidth: Math.min(MAX_WIDTH_PX, anchor.right - EDGE_PX),
});
