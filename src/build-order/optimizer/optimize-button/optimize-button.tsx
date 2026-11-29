import { useEffect, useRef } from 'react';
import { HeaderButton } from '../../editor-header/header-button/header-button.tsx';
import { OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { toOptimizeDisabledReason } from './optimize-button.helpers.ts';
import type { Build, BuildCatalog } from '../../build-order.types.ts';
import type { SimulationResult } from '../../engine/engine.types.ts';
import type { OptimizerControls } from '../hooks/use-optimizer.ts';

interface OptimizeButtonProps {
  build: Build;
  result: Pick<SimulationResult, 'diagnostics'>;
  catalog: BuildCatalog;
  optimizer: OptimizerControls;
}

// Top right of the timeline (US-010): off with its reason, and while it searches; the focus comes back once it is done.
export const OptimizeButton = ({ build, result, catalog, optimizer }: OptimizeButtonProps) => {
  const ref = useRef<HTMLButtonElement>(null);
  const isRunning = optimizer.status === 'running';
  const wasRunning = useRef(isRunning);
  const reason = optimizer.isSupported ? toOptimizeDisabledReason(build, result, catalog) : OPTIMIZER_TEXTS.unsupported;

  useEffect(() => {
    if (wasRunning.current && !isRunning) ref.current?.focus();
    wasRunning.current = isRunning;
  }, [isRunning]);

  return (
    <HeaderButton ref={ref} size="text" isDisabled={reason !== null || isRunning} tooltip={reason ?? undefined} onClick={optimizer.start}>
      {OPTIMIZER_TEXTS.button}
    </HeaderButton>
  );
};
