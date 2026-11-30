import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePanelDismiss } from '../../../build-editor/step-panel/hooks/use-panel-dismiss.ts';
import { toTooltipPosition } from '../../../control-tooltip/control-tooltip.helpers.ts';
import { OPTIMIZER_TEXTS } from '../../optimizer.constants.ts';
import { DEFAULT_PRIORITIES, PRIORITY_NAMES, toPriorities } from '../../optimizer.priorities.ts';
import { StarText } from '../../../star-text/star-text.tsx';
import { SortableList } from '../sortable-list/sortable-list.tsx';
import type { RefObject } from 'react';
import type { PriorityId } from '../../optimizer.priorities.ts';

interface PrioritiesCardProps {
  id: string;
  priorities: readonly PriorityId[];
  // The ★ of the build in their order, named ('Exalted #3'): their block comes first, its title fixed.
  targets: readonly { uid: string; label: string }[];
  // Rework can run (the reasons of its button).
  canRework: boolean;
  // Page coordinates of the bottom right corner of Rework and its ▾.
  anchor: Pick<DOMRect, 'right' | 'bottom'>;
  // The ▾: a press on it toggles the card, no press outside.
  toggleRef: RefObject<HTMLElement | null>;
  onChange: (priorities: readonly PriorityId[]) => void;
  // The ★ in their new order (an undo entry of the build).
  onOrderTargets: (uids: string[]) => void;
  onRework: () => void;
  onClose: () => void;
  // Escape: closed, the focus back on the ▾.
  onEscape: () => void;
}

const MAX_WIDTH_PX = 260;

const BUTTON_CLASS = 'cursor-pointer border border-line px-2.5 py-0.5 hover:bg-surface-hover disabled:cursor-default disabled:opacity-40';

// Under Rework, right edges aligned, in the family of the Before / After card (US-010, lot 8): the ★ prioritized steps
// first when the build has any, under their fixed title and in their order (the build's), the categories in their
// order, Reset and Rework. Escape or a press outside closes it; the first row takes the focus.
export const PrioritiesCard = ({
  id,
  priorities,
  targets,
  canRework,
  anchor,
  toggleRef,
  onChange,
  onOrderTargets,
  onRework,
  onClose,
  onEscape,
}: PrioritiesCardProps) => {
  const ref = useRef<HTMLDivElement>(null);
  usePanelDismiss(ref, { onEscape, onPressOutside: onClose, ignoredRef: toggleRef });
  const titleId = `${id}-title`;

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>('li')?.focus();
  }, []);

  return createPortal(
    <div
      ref={ref}
      id={id}
      role="dialog"
      aria-labelledby={titleId}
      className={clsx(
        'absolute z-[60] w-max -translate-x-full',
        'border border-[#3b3a44] bg-surface-raised/95 px-3 py-2 text-xs shadow-lg shadow-black/50',
      )}
      style={toTooltipPosition(anchor, MAX_WIDTH_PX)}
    >
      <p id={titleId} className="font-semibold text-text">
        {OPTIMIZER_TEXTS.priorities}
      </p>
      <div className="mt-1.5">
        {targets.length > 0 && (
          <div className="mb-1">
            <p className="py-0.5 pl-11 text-text">
              <StarText text={OPTIMIZER_TEXTS.targets} />
            </p>
            <SortableList
              items={targets.map(({ uid, label }) => ({ id: uid, name: label }))}
              marker={<StarText text="★" />}
              onChange={onOrderTargets}
            />
          </div>
        )}
        <SortableList
          items={priorities.map((id) => ({ id, name: PRIORITY_NAMES[id] }))}
          onChange={(ids) => onChange(toPriorities(ids))}
        />
      </div>
      <div className="mt-2 flex justify-between gap-4">
        <button type="button" onClick={() => onChange(DEFAULT_PRIORITIES)} className={clsx(BUTTON_CLASS, 'text-text')}>
          {OPTIMIZER_TEXTS.reset}
        </button>
        <button type="button" disabled={!canRework} onClick={onRework} className={clsx(BUTTON_CLASS, 'text-accent-soft')}>
          {OPTIMIZER_TEXTS.rework}
        </button>
      </div>
    </div>,
    document.body,
  );
};
