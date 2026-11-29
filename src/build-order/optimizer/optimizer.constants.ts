// Optimize (US-010). Weights and budget are provisional (Aline 2026-11-29), to adjust after trials.

// Score of an order ready before the horizon: weight × seconds left. A unit: 20 + 10 × tech depth + Flux / 100 (9 at most).
export const UNIT_WEIGHT = { base: 20, perTechDepth: 10, fluxDivisor: 100, maxFluxBonus: 9 } as const;
export const RESEARCH_WEIGHT = 5;
// A base is never delayed past its original time (a hard rule of the score); earlier is worth this much (Kieirra 2026-11-29).
export const BASE_WEIGHT = 15;
// A harvester late delays the whole economy; provisional (Kieirra 2026-11-29).
export const HARVESTER_WEIGHT = 5;

// Steps the optimizer may add (harvesters, supply buildings, units on a producer of the build).
export const MAX_ADDED_STEPS = 12;

// Search budget: every worker stops once the best score of all of them has not risen for this many generations of the
// furthest one, or after this time (Kieirra 2026-11-29).
export const NO_GAIN_GENERATIONS = 15;
export const MAX_SEARCH_MS = 6000;
// The overlay stays at least this long, so the search is seen (Kieirra 2026-11-29).
export const MIN_OVERLAY_MS = 1500;
// Generations of a worker between two progress messages.
export const SLICE_MS = 50;

// 20 since only the harvesters and supply buildings move: the score of 40 within 1 %, twice faster on the Legion opening.
export const POPULATION_SIZE = 20;
export const ELITE_COUNT = 2;
export const TOURNAMENT_SIZE = 3;
export const MUTATIONS_PER_CHILD = { min: 1, max: 3 } as const;
// A shift moves one step by 1 to 5 places.
export const MAX_SHIFT = 5;
export const MAX_WORKERS = 4;
// Times an anchor of a candidate build started too early is clicked again later, before the candidate is refused.
export const MAX_ORDER_FIXES = 10;

// Overlay: the dots of « Optimizing… » go from 1 to 3 in this cycle; the percent is announced this often at most.
export const DOTS_CYCLE_MS = 900;
export const ANNOUNCE_MS = 2000;

export const OPTIMIZER_TEXTS = {
  button: 'Optimize',
  empty: 'Empty build.',
  errors: 'Steps in error.',
  nothingToMove: 'No step to optimize.',
  unsupported: 'Not supported by this browser.',
  running: 'Optimizing… {percent} %',
  stop: 'Stop',
  gain: 'Done {before} → {after} · -{delta}',
  added: ' · +{count} {name}',
  sameDone: 'Done {before} · 0:00 · {count} steps earlier',
  noGain: 'Done {before} · no gain',
  supplySuffix: ' · supply not checked',
  failed: 'Optimize failed. Build unchanged.',
  requires: 'Add requirements',
  requiresTooltip: 'Add the missing buildings and researches first.',
} as const;
