import clsx from 'clsx';
import type { ReactNode, Ref } from 'react';

interface HeaderButtonProps {
  // icon: one glyph (Undo, Redo); text: a word (Reset).
  size: 'icon' | 'text';
  isDisabled: boolean;
  onClick: () => void;
  // Tooltip and accessible name of a glyph.
  label?: string;
  // Tooltip alone, the text staying the name (why Copy as BO is off).
  tooltip?: string;
  // To give the focus back (Optimize, US-010).
  ref?: Ref<HTMLButtonElement>;
  // Id of the tooltip of Optimize and Rework while it shows (US-010).
  describedBy?: string;
  children: ReactNode;
}

// Undo, Redo, Reset and Copy as BO: off when there is nothing to do.
export const HeaderButton = ({
  size,
  isDisabled,
  onClick,
  label,
  tooltip,
  ref,
  describedBy,
  children,
}: HeaderButtonProps) => (
  <button
    ref={ref}
    type="button"
    disabled={isDisabled}
    title={tooltip ?? label}
    aria-label={label}
    aria-describedby={describedBy}
    onClick={onClick}
    className={clsx(
      'cursor-pointer border border-line bg-surface py-1.5 text-sm hover:bg-surface-hover',
      'disabled:cursor-default disabled:opacity-40 disabled:hover:bg-surface',
      size === 'icon' && 'px-2.5',
      size === 'text' && 'px-3',
    )}
  >
    {children}
  </button>
);
