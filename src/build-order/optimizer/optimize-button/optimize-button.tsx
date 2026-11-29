import { useEffect, useRef } from 'react';
import { ControlTooltip } from '../../control-tooltip/control-tooltip.tsx';
import { useControlTooltip } from '../../control-tooltip/hooks/use-control-tooltip.ts';
import { HeaderButton } from '../../editor-header/header-button/header-button.tsx';
import { OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { toOptimizeDisabledReason } from './optimize-button.helpers.ts';
import type { Build, BuildCatalog } from '../../build-order.types.ts';
import type { SimulationResult } from '../../engine/engine.types.ts';
import type { OptimizerControls } from '../hooks/use-optimizer.ts';

interface OptimizeButtonProps {
  // Optimize or Rework.
  label: string;
  // What it does, under the name in the tooltip, one paragraph per entry; the reason it is off comes below.
  tooltip: readonly string[];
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
  const controlTooltip = useControlTooltip();
  // Never during a search.
  const tooltipAnchor = isRunning ? null : controlTooltip.anchor;
  const reason = optimizer.isSupported ? toOptimizeDisabledReason(build, result, catalog) : OPTIMIZER_TEXTS.unsupported;

  useEffect(() => {
    if (!hasStarted.current || isRunning) return;
    hasStarted.current = false;
    ref.current?.focus();
  }, [isRunning]);

  const start = () => {
    hasStarted.current = true;
    onStart();
  };

  return (
    <span className="inline-flex" {...controlTooltip.triggerProps}>
      <HeaderButton
        ref={ref}
        size="text"
        isDisabled={reason !== null || isRunning}
        describedBy={tooltipAnchor ? controlTooltip.id : undefined}
        onClick={start}
      >
        {label}
      </HeaderButton>
      {tooltipAnchor && <ControlTooltip id={controlTooltip.id} name={label} description={tooltip} reason={reason} anchor={tooltipAnchor} />}
    </span>
  );
};
