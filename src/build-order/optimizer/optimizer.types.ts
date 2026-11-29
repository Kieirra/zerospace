import type { Build, SideCatalog } from '../build-order.types.ts';

// A step of a candidate build (US-010). An anchor is a step of the original build whose order never changes (Kieirra
// 2026-11-29, réponse A); a free gene goes anywhere: a harvester or a supply building of the original build, or a step
// the optimizer adds.
export type Gene = { kind: 'anchor'; uid: string } | FreeGene;

export type FreeGene = { kind: 'free'; uid: string } | { kind: 'added'; entityId: string; producerUid?: string };

export interface OptimizerInput {
  build: Build;
  factionCatalog: SideCatalog;
  mercenaryCatalog: SideCatalog | null;
}

export interface OptimizerRequest extends OptimizerInput {
  seed: number;
  maxSearchMs: number;
}

// Main thread → worker: start a search, or stop it and send the best build found so far.
export type OptimizerCommand = ({ type: 'start' } & OptimizerRequest) | { type: 'stop' };

export type OptimizerMessage =
  | { type: 'progress'; generation: number; noGain: number; elapsedMs: number; bestScore: number }
  | { type: 'done'; build: Build; score: number }
  | { type: 'failed'; message: string };

export interface OptimizeOutcome {
  kind: 'gain' | 'no-gain' | 'failed';
  build?: Build;
  // Seconds.
  doneBefore: number;
  doneAfter?: number;
  // Steps of the original build ready earlier.
  earlierCount?: number;
  added?: { entityId: string; count: number }[];
  isSupplyChecked: boolean;
}
