import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { encodeBuild } from '../../link/link.codec.ts';
import { MAX_SEARCH_MS, MIN_OVERLAY_MS, NO_GAIN_GENERATIONS } from '../optimizer.constants.ts';
import { hashSeed } from '../optimizer.random.ts';
import {
  INITIAL_SEARCH_PROGRESS,
  toOutcome,
  toPercent,
  toSearchNoGain,
  toSearchProgress,
  toWorkerCount,
} from './use-optimizer.helpers.ts';
import type { Build, SideCatalog } from '../../build-order.types.ts';
import type { SimulationContext } from '../../engine/engine.types.ts';
import type { PriorityId } from '../optimizer.priorities.ts';
import type { OptimizeOutcome, OptimizerCommand, OptimizerMessage, OptimizerMode } from '../optimizer.types.ts';

interface OptimizerOptions {
  build: Build;
  context: SimulationContext;
  faction: SideCatalog;
  mercenary: SideCatalog | null;
  // Once the search is over and the overlay has shown long enough.
  onOutcome: (outcome: OptimizeOutcome) => void;
}

type OptimizerRun = Omit<OptimizerOptions, 'onOutcome'> & { mode: OptimizerMode; priorities: readonly PriorityId[] };

const STOP: OptimizerCommand = { type: 'stop' };

export type OptimizerControls = ReturnType<typeof useOptimizer>;

// Optimize and Rework (US-010): N workers search apart, each from its own seed (hash of the link + its index); their
// builds are simulated again here once all are done. All of them are stopped once the best score of the search has not risen for
// NO_GAIN_GENERATIONS generations of the furthest one; they also stop with the build changing or the editor leaving.
export const useOptimizer = ({ build, context, faction, mercenary, onOutcome }: OptimizerOptions) => {
  const [run, setRun] = useState<OptimizerRun | null>(null);
  const [percent, setPercent] = useState(0);
  const workers = useRef<Worker[]>([]);
  // Another build during the search (an address pasted): cancelled, nothing replaced.
  if (run !== null && run.build !== build) setRun(null);

  const handleOutcome = useEffectEvent((outcome: OptimizeOutcome) => {
    setRun(null);
    onOutcome(outcome);
  });

  useEffect(() => {
    if (run === null) return;
    const startedAt = performance.now();
    const count = toWorkerCount(navigator.hardwareConcurrency);
    const seed = hashSeed(encodeBuild(run.build));
    const builds = new Map<number, Build>();
    let search = INITIAL_SEARCH_PROGRESS;
    let isStopping = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let isOver = false;
    const finish = (outcome: OptimizeOutcome) => {
      isOver = true;
      timer = setTimeout(() => handleOutcome(outcome), Math.max(0, MIN_OVERLAY_MS - (performance.now() - startedAt)));
    };
    const fail = () => {
      if (!isOver) finish({ kind: 'failed', mode: run.mode, doneBefore: 0, isSupplyChecked: run.context.isSupplyChecked });
    };
    const onMessage = (index: number, message: OptimizerMessage) => {
      if (isOver) return;
      if (message.type === 'failed') return fail();
      if (message.type === 'progress') {
        // Rework searching as Optimize first: its generations without gain do not stop the others.
        if (!message.isSeeding) search = toSearchProgress(search, message);
        const noGain = toSearchNoGain(search);
        const progress = toPercent({ elapsedMs: performance.now() - startedAt, noGain });
        setPercent((current) => Math.max(current, progress));
        if (noGain >= NO_GAIN_GENERATIONS && !isStopping) {
          isStopping = true;
          for (const worker of created) worker.postMessage(STOP);
        }
        return;
      }
      builds.set(index, message.build);
      if (builds.size < count) return;
      setPercent(100);
      finish(toOutcome(run.build, [...builds.values()], run.context, run.mode, run.priorities));
    };
    const created = Array.from({ length: count }, (_, index) => {
      const worker = new Worker(new URL('../optimizer.worker.ts', import.meta.url), { type: 'module' });
      worker.addEventListener('message', (event: MessageEvent<OptimizerMessage>) => onMessage(index, event.data));
      worker.addEventListener('error', fail);
      const command: OptimizerCommand = {
        type: 'start',
        build: run.build,
        factionCatalog: run.faction,
        mercenaryCatalog: run.mercenary,
        seed: (seed + index) >>> 0,
        maxSearchMs: MAX_SEARCH_MS,
        mode: run.mode,
        priorities: run.priorities,
      };
      worker.postMessage(command);
      return worker;
    });
    workers.current = created;
    return () => {
      clearTimeout(timer);
      for (const worker of created) worker.terminate();
      workers.current = [];
    };
  }, [run]);

  // Stable while the build stays: the memoized timeline receives them. The priorities of the Rework menu (lot 8).
  const start = useCallback((mode: OptimizerMode, priorities: readonly PriorityId[]) => {
    setPercent(0);
    setRun({ build, context, faction, mercenary, mode, priorities });
  }, [build, context, faction, mercenary]);
  const stop = useCallback(() => {
    for (const worker of workers.current) worker.postMessage(STOP);
  }, []);
  const status = run === null ? 'idle' : 'running';
  const mode = run?.mode ?? null;
  return useMemo(() => ({ status, mode, percent, isSupported: typeof Worker !== 'undefined', start, stop }), [status, mode, percent, start, stop]);
};
