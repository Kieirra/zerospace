import { useTimelineEditing } from '../timeline-editing.ts';
import { useTimelineMetrics } from '../timeline.metrics.ts';
import { toMoltenLinks, toSegmentStyle } from './molten-links.helpers.ts';
import type { DisplayLane, TimeScale } from '../timeline.types.ts';
import type { MoltenLink } from './molten-links.helpers.ts';

interface MoltenLinksProps {
  lanes: DisplayLane[];
  scale: TimeScale;
  highlightedStepUid: string | null;
}

// Link of a molten form to the unit it made molten (Mazar 2026-11-21): nothing at rest, the lane of the Molten Core and
// the lava of both chips tell enough; a solid lava line when one of its two steps is hovered or selected. Behind the
// label column when scrolled.
export const MoltenLinks = ({ lanes, scale, highlightedStepUid }: MoltenLinksProps) => {
  const metrics = useTimelineMetrics();
  const { selectedUids } = useTimelineEditing();
  const isActive = ({ stepUids }: MoltenLink) => stepUids.some((uid) => uid === highlightedStepUid || selectedUids.has(uid));
  return toMoltenLinks(lanes, scale.pixelsPerSecond, metrics)
    .filter(isActive)
    .flatMap((link) =>
      link.segments.map((segment) => (
        <span
          key={`${link.key}:${segment.x1},${segment.y1},${segment.x2},${segment.y2}`}
          aria-hidden="true"
          className="pointer-events-none absolute"
          style={toSegmentStyle(segment)}
        />
      )),
    );
};
