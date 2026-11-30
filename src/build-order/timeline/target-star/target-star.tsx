import { PriorityStar } from '../../priority-star/priority-star.tsx';

// The ★ of a prioritized step (US-010, lot 8): on the top left corner of its mark, over it, so the mark keeps its size.
// Read by the label of the mark.
export const TargetStar = () => (
  <span className="pointer-events-none absolute -top-[7px] -left-[6px] z-[6] flex leading-none">
    <PriorityStar size={14} />
  </span>
);
