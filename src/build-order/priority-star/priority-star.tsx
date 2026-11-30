import { PRIORITY_STAR_COLOR } from '../build-order.constants.ts';

interface PriorityStarProps {
  // Width and height, px.
  size: number;
  // Read by a screen reader; none: hidden from it (the label of its control names it).
  label?: string;
}

// A step prioritized for Optimize and Rework (US-010, lot 8, Kieirra 2026-11-30): a full yellow star with a thick black
// outline, drawn under the fill (`paint-order: stroke`) so it never eats it. About 1.75 px of outline at 15 px.
export const PriorityStar = ({ size, label }: PriorityStarProps) => (
  <svg
    viewBox="-3 -3 30 30"
    width={size}
    height={size}
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
    className="inline-block shrink-0 overflow-visible"
  >
    <path
      d="M12 1.5l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.6l-6.4 3.5L7 14 1.7 9l7.2-.9z"
      fill={PRIORITY_STAR_COLOR}
      stroke="#000"
      strokeWidth={7}
      strokeLinejoin="round"
      paintOrder="stroke"
    />
  </svg>
);
