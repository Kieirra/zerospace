import clsx from 'clsx';
import { useEffect, useId, useRef, useState } from 'react';
import { usePageAnchor } from '../../../control-tooltip/hooks/use-page-anchor.ts';
import { OPTIMIZER_TEXTS } from '../../optimizer.constants.ts';
import { PrioritiesCard } from '../priorities-card/priorities-card.tsx';
import type { RefObject } from 'react';
import type { PriorityId } from '../../optimizer.priorities.ts';

interface PrioritiesMenuProps {
  priorities: readonly PriorityId[];
  // The ★ of the build in their order, named.
  targets: readonly { uid: string; label: string }[];
  canRework: boolean;
  isRunning: boolean;
  // Rework and its ▾: the card opens under them, right edges aligned.
  anchorRef: RefObject<HTMLElement | null>;
  onChange: (priorities: readonly PriorityId[]) => void;
  onOrderTargets: (uids: string[]) => void;
  onRework: () => void;
}

// The ▾ glued right of Rework (US-010, lot 8), same height, a thin line between them: it opens or closes the card of
// the priorities. Off while a search runs; the focus comes back to it once the Rework it started is done.
export const PrioritiesMenu = ({
  priorities,
  targets,
  canRework,
  isRunning,
  anchorRef,
  onChange,
  onOrderTargets,
  onRework,
}: PrioritiesMenuProps) => {
  const cardId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const hasStarted = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const isShown = isOpen && !isRunning;
  const anchor = usePageAnchor(anchorRef, isShown);

  useEffect(() => {
    if (!hasStarted.current || isRunning) return;
    hasStarted.current = false;
    toggleRef.current?.focus();
  }, [isRunning]);

  const close = () => setIsOpen(false);
  const rework = () => {
    hasStarted.current = true;
    close();
    onRework();
  };

  return (
    <>
      <button
        ref={toggleRef}
        type="button"
        disabled={isRunning}
        aria-label={OPTIMIZER_TEXTS.priorities}
        aria-haspopup="dialog"
        aria-expanded={isShown}
        aria-controls={cardId}
        onClick={() => setIsOpen((current) => !current)}
        className={clsx(
          'cursor-pointer border border-l-0 border-line bg-surface px-1.5 py-1.5 text-sm text-muted hover:bg-surface-hover hover:text-text',
          'disabled:cursor-default disabled:opacity-40 disabled:hover:bg-surface',
        )}
      >
        ▾
      </button>
      {isShown && anchor && (
        <PrioritiesCard
          id={cardId}
          priorities={priorities}
          targets={targets}
          canRework={canRework}
          anchor={anchor}
          toggleRef={toggleRef}
          onChange={onChange}
          onOrderTargets={onOrderTargets}
          onRework={rework}
          onClose={close}
          onEscape={() => {
            close();
            toggleRef.current?.focus();
          }}
        />
      )}
    </>
  );
};
