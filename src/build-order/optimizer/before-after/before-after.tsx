import clsx from 'clsx';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { BEFORE_AFTER_HOVER_MS, OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { BeforeAfterCard } from './before-after-card/before-after-card.tsx';
import type { RefObject } from 'react';
import type { BeforeAfter as Comparison } from './before-after.helpers.ts';

interface BeforeAfterProps {
  comparison: Comparison;
  // Rework and Optimize: the card opens under them, right edges aligned.
  anchorRef: RefObject<HTMLElement | null>;
  onUndo: () => void;
}

// pinned: opened at the end of the run or by a click; hover: while the mouse is on the i or the card.
type CardState = 'closed' | 'hover' | 'pinned';

// The i left of Rework (US-010, lot 7), shown while the comparison of the last run holds: a click opens or closes the
// card, hovering shows it. A thin circled i, no button frame nor native title (Kieirra 2026-11-29), in the accent colour
// on hover, focus and while the card shows. Mounted by run, the card open.
export const BeforeAfter = ({ comparison, anchorRef, onUndo }: BeforeAfterProps) => {
  const cardId = useId();
  const toggleRef = useRef<HTMLSpanElement>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [state, setState] = useState<CardState>('pinned');
  const [anchor, setAnchor] = useState<Pick<DOMRect, 'right' | 'bottom'> | null>(null);
  const isOpen = state !== 'closed';

  useLayoutEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (rect) setAnchor({ right: rect.right + window.scrollX, bottom: rect.bottom + window.scrollY });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isOpen, anchorRef]);

  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  const enter = () => {
    clearTimeout(leaveTimer.current);
    setState((current) => (current === 'closed' ? 'hover' : current));
  };
  // The card sits in the i in the React tree: leaving it may come twice.
  const leave = () => {
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => setState((current) => (current === 'hover' ? 'closed' : current)), BEFORE_AFTER_HOVER_MS);
  };
  const close = () => setState('closed');

  return (
    <span ref={toggleRef} className="inline-flex" onMouseEnter={enter} onMouseLeave={leave}>
      <button
        type="button"
        aria-label={OPTIMIZER_TEXTS.beforeAfter}
        aria-expanded={isOpen}
        aria-controls={cardId}
        onClick={() => setState((current) => (current === 'pinned' ? 'closed' : 'pinned'))}
        className={clsx(
          'flex items-center px-1 hover:text-accent-soft focus-visible:text-accent-soft',
          isOpen ? 'text-accent-soft' : 'text-muted',
        )}
      >
        <svg viewBox="0 0 16 16" width={15} height={15} aria-hidden="true">
          <circle cx="8" cy="8" r="7.25" fill="none" stroke="currentColor" strokeWidth="1" />
          <circle cx="8" cy="4.75" r="0.9" fill="currentColor" />
          <path d="M8 7v4.75" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>
      {isOpen && anchor && (
        <BeforeAfterCard
          id={cardId}
          comparison={comparison}
          anchor={anchor}
          toggleRef={toggleRef}
          onClose={close}
          onUndo={onUndo}
          onMouseEnter={enter}
          onMouseLeave={leave}
        />
      )}
    </span>
  );
};
