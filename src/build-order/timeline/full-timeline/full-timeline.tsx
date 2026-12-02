import { useElementWidth } from '../../hooks/use-element-width.ts';
import { useItemPopovers } from '../hooks/use-item-popovers.ts';
import { IdleHatch } from '../idle-hatch/idle-hatch.tsx';
import { ProducerLanes } from '../producer-lanes/producer-lanes.tsx';
import { ReadyMark } from '../ready-mark/ready-mark.tsx';
import { withEnergyLegend } from '../energy-marks/energy-marks.helpers.ts';
import { withSlotLegend } from '../slot-marks/slot-marks.helpers.ts';
import { ResourcesGroup } from '../resources-group/resources-group.tsx';
import { useTimeCursor } from '../time-cursor/hooks/use-time-cursor.ts';
import { TimeCursor } from '../time-cursor/time-cursor.tsx';
import { getStateAt, toCursorAnnouncement } from '../time-cursor/time-cursor.helpers.ts';
import { TimelineFrame } from '../timeline-frame/timeline-frame.tsx';
import { MoltenLinkButton } from '../molten-link-button/molten-link-button.tsx';
import { TimelineLegend } from '../timeline-legend/timeline-legend.tsx';
import { TimelinePopovers } from '../timeline-popovers/timeline-popovers.tsx';
import { TurretButton } from '../turret-button/turret-button.tsx';
import { FALLBACK_FRAME_PX, LABEL_COLUMN_PX, RIGHT_LABEL_COLUMN_PX, TRACK_END_PADDING_PX } from '../timeline.constants.ts';
import { toLegendKinds, toTimelineItems, toTimeScale } from '../timeline.helpers.ts';
import { toProducerLanes } from '../timeline.lanes.ts';
import { toMiscEndTime } from '../timeline.misc.ts';
import { COMPACT_METRICS, TimelineMetricsContext } from '../timeline.metrics.ts';
import { toFullLanes, toFullLegendKinds, toResourceTracks } from './full-timeline.helpers.ts';
import type { FullLane, TimelineViewProps } from '../timeline.types.ts';

// The lanes (one per building, in the order they begin) under the Resources group, with idle time,
// ready marks, queued time or stacks on the right, and the time cursor.
export const FullTimeline = ({ result, build, catalog, highlightedStepUid, onHighlight }: TimelineViewProps) => {
  const { ref, width } = useElementWidth<HTMLDivElement>(FALLBACK_FRAME_PX);
  const trackWidth = width - LABEL_COLUMN_PX - RIGHT_LABEL_COLUMN_PX - TRACK_END_PADDING_PX;
  const items = toTimelineItems(result, catalog, build);
  const scale = toTimeScale(Math.max(result.endTime, toMiscEndTime(items, trackWidth)), trackWidth);
  const lanes = toFullLanes(toProducerLanes(items, result.lanes, scale), result.lanes);
  const { opened, events, close } = useItemPopovers(onHighlight);
  const { cursor, zoneProps } = useTimeCursor(result.endTime, scale, ref);
  const cursorState = cursor && getStateAt(result, cursor.t);

  const decorate = (lane: FullLane) => ({
    rightLabel: lane.rightLabel,
    rightContent: lane.turrets && <TurretButton laneId={lane.id} laneLabel={lane.label} turrets={lane.turrets} catalog={catalog} />,
    overlay: (
      <>
        {lane.readyAt !== null && <ReadyMark readyAt={lane.readyAt} scale={scale} />}
        {lane.idle.map((span) => (
          <IdleHatch key={span.from} span={span} scale={scale} />
        ))}
      </>
    ),
  });

  return (
    <TimelineMetricsContext value={COMPACT_METRICS}>
      <section aria-label="Timeline" className="flex flex-col gap-2.5">
        <div className="flex items-center gap-4">
          <TimelineLegend kinds={withEnergyLegend(withSlotLegend(toFullLegendKinds(toLegendKinds(items), lanes), lanes), lanes)} />
          <MoltenLinkButton />
        </div>
        <TimelineFrame
          frameRef={ref}
          scale={scale}
          zoneProps={zoneProps}
          cursorAt={cursor?.t ?? null}
          announcement={cursor?.isFromKeyboard && cursorState ? toCursorAnnouncement(cursorState) : ''}
        >
          <ResourcesGroup tracks={toResourceTracks(result, scale.totalSeconds)} scale={scale} />
          {/* Two zones read apart: the resources above, the lanes below (Kieirra 2026-11-19). */}
          <div aria-hidden="true" className="my-2 border-t border-line" style={{ marginRight: -TRACK_END_PADDING_PX }} />
          <ProducerLanes
            lanes={lanes}
            scale={scale}
            catalog={catalog}
            highlightedStepUid={highlightedStepUid}
            events={events}
            decorate={decorate}
          />
        </TimelineFrame>
        {cursor && cursorState && (
          <TimeCursor state={cursorState} position={cursor.position} />
        )}
        <TimelinePopovers opened={opened} catalog={catalog} onClose={close} />
      </section>
    </TimelineMetricsContext>
  );
};
