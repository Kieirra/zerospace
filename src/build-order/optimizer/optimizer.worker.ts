import { createSimulationContext } from '../engine/engine.ts';
import { SLICE_MS } from './optimizer.constants.ts';
import { createIsland, endSeedingAfter, evolve, isSearchOver, toBestBuild, toProgress } from './optimizer.search.ts';
import type { OptimizerCommand, OptimizerMessage, OptimizerRequest } from './optimizer.types.ts';

// Optimize and Rework worker (US-010), thin on purpose: the search lives in the pure modules. It runs `evolve` by slices
// of about SLICE_MS, posts the progress after each one, and the best build once over or asked to stop.
let isStopped = false;

const post = (message: OptimizerMessage) => self.postMessage(message);

const fail = (error: unknown) => post({ type: 'failed', message: error instanceof Error ? error.message : String(error) });

const search = (request: OptimizerRequest) => {
  const startedAt = performance.now();
  const context = createSimulationContext(request.build, request.factionCatalog, request.mercenaryCatalog);
  const island = createIsland({ build: request.build, context, mode: request.mode, priorities: request.priorities }, request.seed);
  const runSlice = () => {
    try {
      const sliceEnd = performance.now() + SLICE_MS;
      let progress = evolve(island, 1);
      while (performance.now() < sliceEnd && !isSearchOver(progress, performance.now() - startedAt, request.maxSearchMs)) {
        progress = evolve(island, 1);
      }
      const elapsedMs = performance.now() - startedAt;
      endSeedingAfter(island, elapsedMs, request.maxSearchMs);
      progress = toProgress(island);
      post({ type: 'progress', ...progress, elapsedMs });
      if (isStopped || isSearchOver(progress, elapsedMs, request.maxSearchMs)) post({ type: 'done', ...toBestBuild(island) });
      else setTimeout(runSlice, 0);
    } catch (error) {
      fail(error);
    }
  };
  runSlice();
};

self.addEventListener('message', (event: MessageEvent<OptimizerCommand>) => {
  if (event.data.type === 'stop') {
    isStopped = true;
    return;
  }
  try {
    search(event.data);
  } catch (error) {
    fail(error);
  }
});
