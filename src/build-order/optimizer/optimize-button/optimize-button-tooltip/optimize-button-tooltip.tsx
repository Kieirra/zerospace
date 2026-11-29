import clsx from 'clsx';
import { createPortal } from 'react-dom';
import { KIND_COLORS } from '../../../build-order.constants.ts';
import { toTooltipPosition } from './optimize-button-tooltip.helpers.ts';

interface OptimizeButtonTooltipProps {
  id: string;
  name: string;
  description: string;
  // Why the button is off, null when it can run.
  reason: string | null;
  // Viewport rectangle of the button.
  anchor: DOMRect;
}

// In the page body, like the tooltip of a palette tile: the panel would clip it.
export const OptimizeButtonTooltip = ({ id, name, description, reason, anchor }: OptimizeButtonTooltipProps) =>
  createPortal(
    <div
      id={id}
      role="tooltip"
      className={clsx(
        'pointer-events-none fixed z-[60] w-max -translate-x-full',
        'border border-[#3b3a44] bg-surface-raised/95 px-3 py-2 text-xs shadow-lg shadow-black/50',
      )}
      style={toTooltipPosition(anchor)}
    >
      <p className="font-semibold text-text">{name}</p>
      <p className="mt-0.5 leading-snug text-muted">{description}</p>
      {reason && (
        <p className="mt-1 leading-snug" style={{ color: KIND_COLORS.idle }}>
          {reason}
        </p>
      )}
    </div>,
    document.body,
  );
