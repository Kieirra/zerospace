import clsx from 'clsx';
import { createPortal } from 'react-dom';
import { KIND_COLORS } from '../build-order.constants.ts';
import { toTooltipPosition } from './control-tooltip.helpers.ts';

interface ControlTooltipProps {
  id: string;
  name: string;
  // What it does, one paragraph per entry.
  description: readonly string[];
  // Why the control is off, null when it can run.
  reason: string | null;
  // Viewport rectangle of the control.
  anchor: DOMRect;
}

// Tooltip of Optimize, Rework and Add requirements (US-010). In the page body, like the tooltip of a palette tile: the
// panel would clip it.
export const ControlTooltip = ({ id, name, description, reason, anchor }: ControlTooltipProps) =>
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
      {description.map((paragraph, index) => (
        <p key={paragraph} className={clsx('leading-snug text-muted', index === 0 ? 'mt-0.5' : 'mt-1.5')}>
          {paragraph}
        </p>
      ))}
      {reason && (
        <p className="mt-1 leading-snug" style={{ color: KIND_COLORS.idle }}>
          {reason}
        </p>
      )}
    </div>,
    document.body,
  );
