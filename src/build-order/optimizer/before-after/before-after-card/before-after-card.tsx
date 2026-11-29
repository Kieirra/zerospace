import clsx from 'clsx';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { KIND_COLORS } from '../../../build-order.constants.ts';
import { usePanelDismiss } from '../../../build-editor/step-panel/hooks/use-panel-dismiss.ts';
import { OPTIMIZER_TEXTS } from '../../optimizer.constants.ts';
import { toTooltipPosition } from '../../../control-tooltip/control-tooltip.helpers.ts';
import type { RefObject } from 'react';
import type { BeforeAfter } from '../before-after.helpers.ts';

interface BeforeAfterCardProps {
  id: string;
  comparison: BeforeAfter;
  // Page coordinates of the bottom right corner of the buttons: the card follows the page scroll.
  anchor: Pick<DOMRect, 'right' | 'bottom'>;
  // The i: a press on it toggles the card, no press outside.
  toggleRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  onUndo: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

const MAX_WIDTH_PX = 420;

// Under Rework and Optimize, right edges aligned, in the family of their tooltip but interactive (US-010, lot 7): the
// run, its counts, the rows that changed and Undo. ✕, Escape or a press outside closes it.
export const BeforeAfterCard = ({ id, comparison, anchor, toggleRef, onClose, onUndo, onMouseEnter, onMouseLeave }: BeforeAfterCardProps) => {
  const ref = useRef<HTMLDivElement>(null);
  usePanelDismiss(ref, { onEscape: onClose, onPressOutside: onClose, ignoredRef: toggleRef });
  const titleId = `${id}-title`;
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
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p id={titleId} className="font-semibold text-text">
            {comparison.title}
          </p>
          {comparison.counts && <p className="mt-0.5 text-muted tabular-nums">{comparison.counts}</p>}
        </div>
        <button
          type="button"
          aria-label={OPTIMIZER_TEXTS.close}
          title={OPTIMIZER_TEXTS.close}
          onClick={onClose}
          className="cursor-pointer text-muted hover:text-text"
        >
          ✕
        </button>
      </div>
      {comparison.rows.length > 0 && (
        <table className="mt-2 tabular-nums">
          <thead>
            <tr className="text-muted">
              <td />
              <th scope="col" className="pl-4 text-right font-normal">
                {OPTIMIZER_TEXTS.before}
              </th>
              <th scope="col" className="pl-4 text-right font-normal">
                {OPTIMIZER_TEXTS.after}
              </th>
              <td />
            </tr>
          </thead>
          <tbody>
            {comparison.rows.map(({ label, before, after, sense }) => (
              <tr key={label}>
                <th scope="row" className="py-0.5 text-left font-normal text-text">
                  {label}
                </th>
                <td className="pl-4 text-right text-muted">{before}</td>
                <td className="pl-4 text-right text-text">{after}</td>
                <td
                  className={clsx('pl-2', sense === 'better' && 'text-heal')}
                  style={sense === 'worse' ? { color: KIND_COLORS.idle } : undefined}
                >
                  {sense === 'better' ? '▲' : '▼'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="mt-2 flex justify-end">
        <button type="button" onClick={onUndo} className="cursor-pointer border border-line px-2.5 py-0.5 text-accent-soft hover:bg-surface-hover">
          {OPTIMIZER_TEXTS.undo}
        </button>
      </div>
    </div>,
    document.body,
  );
};
