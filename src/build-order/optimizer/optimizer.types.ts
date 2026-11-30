import type { Build, SideCatalog } from '../build-order.types.ts';
import type { PriorityId } from './optimizer.priorities.ts';

// Optimize keeps the order of the build; Rework may change it and remove a duplicate producer building (US-010, lot 6).
export type OptimizerMode = 'optimize' | 'rework';

// A step of a candidate build (US-010). An anchor is a step of the original build whose order never changes (Kieirra
// 2026-11-29, réponse A); a free gene goes anywhere: a harvester or a supply building of the original build (with
// Rework, every step of it), or a step the optimizer adds. A removed gene (Rework) stays in the genome, out of the build.
export type Gene = { kind: 'anchor'; uid: string } | FreeGene;

export type FreeGene = { kind: 'free'; uid: string; isRemoved?: boolean } | AddedGene;

// A step the optimizer adds. Rework (lot 9): a copy of a producer building of the build carries a `key` (`+1`, `+2`…),
// the units added on it are pinned on that key (`producerUid`), a loop with `repeat`; the decoding gives the key its uid.
export interface AddedGene {
  kind: 'added';
  entityId: string;
  producerUid?: string;
  key?: string;
  repeat?: true;
}

export interface OptimizerInput {
  build: Build;
  factionCatalog: SideCatalog;
  mercenaryCatalog: SideCatalog | null;
}

export interface OptimizerRequest extends OptimizerInput {
  seed: number;
  maxSearchMs: number;
  mode: OptimizerMode;
  // Order of the weights (lot 8).
  priorities: readonly PriorityId[];
}

// Main thread → worker: start a search, or stop it and send the best build found so far.
export type OptimizerCommand = ({ type: 'start' } & OptimizerRequest) | { type: 'stop' };

export type OptimizerMessage =
  | {
      type: 'progress';
      generation: number;
      noGain: number;
      elapsedMs: number;
      bestScore: number;
      // The ready times of the ★ of the best build, in their order (lot 8).
      bestTargetEnds: readonly number[];
      isSeeding: boolean;
    }
  | { type: 'done'; build: Build; score: number }
  | { type: 'failed'; message: string };

export interface OptimizeOutcome {
  kind: 'gain' | 'no-gain' | 'failed';
  mode: OptimizerMode;
  build?: Build;
  // Seconds.
  doneBefore: number;
  doneAfter?: number;
  // Steps of the original build ready earlier.
  earlierCount?: number;
  added?: { entityId: string; count: number }[];
  // Rework only: the steps of the original build in another order, and the count of the ones removed.
  reworked?: { movedUids: string[]; removedCount: number };
  isSupplyChecked: boolean;
}
