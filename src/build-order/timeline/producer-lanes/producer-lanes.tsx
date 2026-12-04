import { EnergyMarks } from '../energy-marks/energy-marks.tsx';
import { MoltenLinks } from '../molten-links/molten-links.tsx';
import { SlotMarks } from '../slot-marks/slot-marks.tsx';
import { TimelineLane } from '../timeline-lane/timeline-lane.tsx';
import type { ReactNode } from 'react';
import type { BuildCatalog } from '../../build-order.types.ts';
import type { FullLane, LaneNote, TimelineItemEvents, TimeScale } from '../timeline.types.ts';

interface ProducerLanesProps {
  lanes: FullLane[];
  scale: TimeScale;
  catalog: BuildCatalog;
  highlightedStepUid: string | null;
  events: TimelineItemEvents;
  // Right label, or what replaces it, and marks under the items of each lane.
  decorate: (lane: FullLane) => { rightLabel: LaneNote | null; rightContent?: ReactNode; overlay: ReactNode };
}

// One lane per building, with what `decorate` gives it: its right label (energy) or turret button and the marks under its items
// (mercenary slots, production charges, Molten Core energy).
export const ProducerLanes = ({
  lanes,
  scale,
  catalog,
  highlightedStepUid,
  events,
  decorate,
}: ProducerLanesProps) => (
  <div className="relative">
    {lanes.map((lane) => {
      const decoration = decorate(lane);
      return (
        <TimelineLane
          key={lane.id}
          lane={lane}
          scale={scale}
          catalog={catalog}
          highlightedStepUid={highlightedStepUid}
          events={events}
          rightLabel={decoration.rightLabel}
          rightContent={decoration.rightContent}
        >
          {decoration.overlay}
          <SlotMarks marks={lane.slotMarks} scale={scale} />
          {lane.energy && <EnergyMarks energy={lane.energy} scale={scale} />}
        </TimelineLane>
      );
    })}
    <MoltenLinks lanes={lanes} scale={scale} highlightedStepUid={highlightedStepUid} />
  </div>
);
