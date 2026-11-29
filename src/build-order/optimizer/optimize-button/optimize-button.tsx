import { useEffect, useId, useRef, useState } from 'react';
import { HeaderButton } from '../../editor-header/header-button/header-button.tsx';
import { OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { OptimizeButtonTooltip } from './optimize-button-tooltip/optimize-button-tooltip.tsx';
import { toOptimizeDisabledReason } from './optimize-button.helpers.ts';
import type { FocusEvent } from 'react';
import type { Build, BuildCatalog } from '../../build-order.types.ts';
import type { SimulationResult } from '../../engine/engine.types.ts';
import type { OptimizerControls } from '../hooks/use-optimizer.ts';

interface OptimizeButtonProps {
  // Optimize or Rework.
  label: string;
  // What it does, under the name in the tooltip; the reason it is off comes below.
  tooltip: string;
  build: Build;
  result: Pick<SimulationResult, 'diagnostics'>;
  catalog: BuildCatalog;
  optimizer: Pick<OptimizerControls, 'status' | 'isSupported'>;
  onStart: () => void;
}

// Top right of the timeline (US-010): off with its reason, and while a search runs; the focus comes back to the button
// that started it once it is done. Its tooltip shows at once on hover and keyboard focus (the native title came too late).
export const OptimizeButton = ({ label, tooltip, build, result, catalog, optimizer, onStart }: OptimizeButtonProps) => {
  const ref = useRef<HTMLButtonElement>(null);
  const isRunning = optimizer.status === 'running';
  const hasStarted = useRef(false);
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const tooltipId = useId();
  const isTooltipShown = anchor !== null && !isRunning;
  const reason = optimizer.isSupported ? toOptimizeDisabledReason(build, result, catalog) : OPTIMIZER_TEXTS.unsupported;

  useEffect(() => {
    if (!hasStarted.current || isRunning) return;
    hasStarted.current = false;
    ref.current?.focus();
  }, [isRunning]);

  useEffect(() => {
    if (!isTooltipShown) return;
    const hideOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAnchor(null);
    };
    document.addEventListener('keydown', hideOnEscape);
    return () => document.removeEventListener('keydown', hideOnEscape);
  }, [isTooltipShown]);

  const start = () => {
    hasStarted.current = true;
    onStart();
  };

  // Keyboard focus only: the focus given back after a search started by a click shows nothing.
  const showOnFocus = (event: FocusEvent<HTMLSpanElement>) => {
    if (event.target.matches(':focus-visible')) setAnchor(event.currentTarget.getBoundingClientRect());
  };

  return (
    <span
      className="inline-flex"
      onMouseEnter={(event) => setAnchor(event.currentTarget.getBoundingClientRect())}
      onMouseLeave={() => setAnchor(null)}
      onFocus={showOnFocus}
      onBlur={() => setAnchor(null)}
    >
      <HeaderButton
        ref={ref}
        size="text"
        isDisabled={reason !== null || isRunning}
        describedBy={isTooltipShown ? tooltipId : undefined}
        onClick={start}
      >
        {label}
      </HeaderButton>
      {isTooltipShown && (
        <OptimizeButtonTooltip id={tooltipId} name={label} description={tooltip} reason={reason} anchor={anchor} />
      )}
    </span>
  );
};
