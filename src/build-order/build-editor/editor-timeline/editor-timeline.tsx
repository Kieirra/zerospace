import { memo, useRef } from 'react';
import { NoticeBanner } from '../../notice-banner/notice-banner.tsx';
import { BeforeAfter } from '../../optimizer/before-after/before-after.tsx';
import { toTargetLabels } from '../build-editor.targets.ts';
import { OptimizeButton } from '../../optimizer/optimize-button/optimize-button.tsx';
import { toOptimizeDisabledReason } from '../../optimizer/optimize-button/optimize-button.helpers.ts';
import { OPTIMIZER_TEXTS } from '../../optimizer/optimizer.constants.ts';
import { OptimizingOverlay } from '../../optimizer/optimizing-overlay/optimizing-overlay.tsx';
import { usePriorities } from '../../optimizer/priorities/hooks/use-priorities.ts';
import { PrioritiesMenu } from '../../optimizer/priorities/priorities-menu/priorities-menu.tsx';
import { FullTimeline } from '../../timeline/full-timeline/full-timeline.tsx';
import { TimelineEditingContext } from '../../timeline/timeline-editing.ts';
import { toGlobalErrorTexts } from './editor-timeline.helpers.ts';
import type { ShownBeforeAfter } from '../../optimizer/before-after/hooks/use-before-after.ts';
import type { OptimizerControls } from '../../optimizer/hooks/use-optimizer.ts';
import type { TimelineEditing } from '../../timeline/timeline-editing.ts';
import type { TimelineViewProps } from '../../timeline/timeline.types.ts';

interface EditorTimelineProps extends TimelineViewProps {
  editing: TimelineEditing;
  optimizer: OptimizerControls;
  // The last run that changed the build, while that build stays.
  beforeAfter: Pick<ShownBeforeAfter, 'id' | 'comparison'> | null;
  onUndo: () => void;
  // The ★ in the order of the priorities card (lot 8).
  onOrderTargets: (uids: string[]) => void;
}

// The editor's main area: Before / After, Rework with its priorities (▾) and Optimize at the top right, the errors of no
// step, then the live timeline, blurred while they search; both runs follow the priorities kept by the browser; a click on a mark selects its step, dragging it changes its time. Memoized: the hover-free renders (title, author) skip the heaviest
// part of the page.
export const EditorTimeline = memo(({ editing, optimizer, beforeAfter, onUndo, onOrderTargets, ...props }: EditorTimelineProps) => {
  const errors = toGlobalErrorTexts(props.result);
  const isOptimizing = optimizer.status === 'running';
  const buttonsRef = useRef<HTMLDivElement>(null);
  const reworkRef = useRef<HTMLSpanElement>(null);
  const { priorities, change } = usePriorities();
  const canRework = optimizer.isSupported && toOptimizeDisabledReason(props.build, props.result, props.catalog) === null;
  const startRework = () => optimizer.start('rework', priorities);
  return (
    <section aria-labelledby="live-timeline-title" aria-busy={isOptimizing} className="min-w-0 border border-line bg-panel p-3">
      <div className="mb-2.5 flex items-baseline justify-between">
        <h2 id="live-timeline-title" className="label-caps text-xs">
          Timeline · live
        </h2>
        <div ref={buttonsRef} className="flex gap-2">
          {beforeAfter && !isOptimizing && (
            <BeforeAfter key={beforeAfter.id} comparison={beforeAfter.comparison} anchorRef={buttonsRef} onUndo={onUndo} />
          )}
          <span ref={reworkRef} className="inline-flex">
            <OptimizeButton
              label={OPTIMIZER_TEXTS.rework}
              tooltip={OPTIMIZER_TEXTS.reworkTooltip}
              build={props.build}
              result={props.result}
              catalog={props.catalog}
              optimizer={optimizer}
              onStart={startRework}
            />
            <PrioritiesMenu
              priorities={priorities}
              targets={toTargetLabels(props.build, props.catalog)}
              canRework={canRework}
              isRunning={isOptimizing}
              anchorRef={reworkRef}
              onChange={change}
              onOrderTargets={onOrderTargets}
              onRework={startRework}
            />
          </span>
          <OptimizeButton
            label={OPTIMIZER_TEXTS.button}
            tooltip={OPTIMIZER_TEXTS.buttonTooltip}
            build={props.build}
            result={props.result}
            catalog={props.catalog}
            optimizer={optimizer}
            onStart={() => optimizer.start('optimize', priorities)}
          />
        </div>
      </div>
      <div className="relative">
        {errors.length > 0 && (
          <div className="mb-2.5 flex flex-col gap-1.5">
            {errors.map((text) => (
              <NoticeBanner key={text} text={text} />
            ))}
          </div>
        )}
        <TimelineEditingContext value={editing}>
          <FullTimeline {...props} />
        </TimelineEditingContext>
        {isOptimizing && (
          <OptimizingOverlay
            text={optimizer.mode === 'rework' ? OPTIMIZER_TEXTS.reworking : OPTIMIZER_TEXTS.running}
            percent={optimizer.percent}
            onStop={optimizer.stop}
          />
        )}
      </div>
    </section>
  );
});
