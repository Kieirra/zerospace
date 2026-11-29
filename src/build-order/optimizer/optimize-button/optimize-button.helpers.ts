import { isEmptyBuild, toAllSteps } from '../../build-editor/build-editor.helpers.ts';
import { OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { isFrozenStep } from '../optimizer.genome.ts';
import type { Build, BuildCatalog } from '../../build-order.types.ts';
import type { SimulationResult } from '../../engine/engine.types.ts';

// Why Optimize is off (US-010), null when it can run.
export const toOptimizeDisabledReason = (build: Build, result: Pick<SimulationResult, 'diagnostics'>, catalog: BuildCatalog) => {
  if (isEmptyBuild(build)) return OPTIMIZER_TEXTS.empty;
  if (result.diagnostics.some(({ severity }) => severity === 'error')) return OPTIMIZER_TEXTS.errors;
  if (toAllSteps(build).every((step) => isFrozenStep(step, catalog))) return OPTIMIZER_TEXTS.nothingToMove;
  return null;
};
