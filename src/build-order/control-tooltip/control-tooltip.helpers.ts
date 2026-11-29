const GAP_PX = 6;
const EDGE_PX = 8;
const MAX_WIDTH_PX = 288;

// Under the control, right edges aligned: Optimize and Rework sit at the top right of the timeline, Add requirements at
// the top right of Add step. Narrower rather than past the left edge of the screen. The Before / After card is wider
// (US-010, lot 7).
export const toTooltipPosition = (anchor: Pick<DOMRect, 'right' | 'bottom'>, maxWidthPx = MAX_WIDTH_PX) => ({
  left: anchor.right,
  top: anchor.bottom + GAP_PX,
  maxWidth: Math.min(maxWidthPx, anchor.right - EDGE_PX),
});
