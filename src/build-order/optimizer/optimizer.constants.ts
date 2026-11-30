// Optimize (US-010). Weights and budget are provisional (Aline 2026-11-29), to adjust after trials.

// Score of an order ready before the horizon: weight × seconds left. A unit: 20 + 10 × tech depth + Flux / 100 (9 at most).
export const UNIT_WEIGHT = { base: 20, perTechDepth: 10, fluxDivisor: 100, maxFluxBonus: 9 } as const;
export const RESEARCH_WEIGHT = 5;
// A base is never delayed past its original time (a hard rule of the score); earlier is worth this much (Kieirra 2026-11-29).
export const BASE_WEIGHT = 15;
// A harvester late delays the whole economy; provisional (Kieirra 2026-11-29).
export const HARVESTER_WEIGHT = 5;

// Lot 8: another order of the priorities weighs each category this many times the one ranked below. A unit from this
// tech depth is high-tech (Legion: Mammoth, Dark Disciple; Protectorate: Sentinel; Grell: Skrell; Xol: Echo).
export const PRIORITY_RANK_RATIO = 4;
export const HIGH_TECH_DEPTH = 2;

// Steps the optimizer may add (harvesters, supply buildings, units on a producer of the build).
export const MAX_ADDED_STEPS = 12;
// Rework with ★ targets (lot 8): the harvesters and supply buildings may go past MAX_ADDED_STEPS, up to this count of
// added steps, the units staying under MAX_ADDED_STEPS (a build of a few targets starts almost empty).
export const MAX_TARGET_ADDED_STEPS = 30;
// Rework (lot 9): copies of a producer building of the build it may add, within the count of added steps.
export const MAX_ADDED_PRODUCERS = 3;

// Search budget: every worker stops once the best score of all of them has not risen for this many generations of the
// furthest one, or after this time (Kieirra 2026-11-29).
export const NO_GAIN_GENERATIONS = 15;
export const MAX_SEARCH_MS = 6000;
// Rework first searches as Optimize, its best build a floor for the rest (US-010, lot 6): half the time at most.
export const SEEDING_SHARE = 0.5;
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

// Before / After card (US-010, lot 7): rows at most; a mouse leaving the i or the card has this long to reach the other.
export const MAX_BEFORE_AFTER_ROWS = 8;
export const BEFORE_AFTER_HOVER_MS = 150;

export const OPTIMIZER_TEXTS = {
  button: 'Optimize',
  // Tooltips: one paragraph per entry.
  buttonTooltip: [
    'Runs a genetic algorithm that tries many variants of your build to cut the waiting time between steps.',
    'Your steps keep their order. It starts them earlier, moves harvesters and supply buildings, and adds units where a producer sits idle.',
    'It follows the priorities set in the Rework menu. Steps you mark with ★ from their right click menu come out first.',
    'Undo brings your build back.',
  ],
  rework: 'Rework',
  reworkTooltip: [
    'Runs a genetic algorithm that tries many variants of your build, and this one may change your build order.',
    'Steps can swap places, harvesters, supply buildings and extra production buildings are added where they help, and an extra production building can be removed when the economy cannot keep it busy. Talents and Misc steps never move.',
    'It follows the priorities set in the Rework menu. Steps you mark with ★ from their right click menu come out first.',
    'Undo brings your build back.',
  ],
  empty: 'Empty build.',
  errors: 'Steps in error.',
  nothingToMove: 'No step to optimize.',
  unsupported: 'Not supported by this browser.',
  running: 'Optimizing… {percent} %',
  reworking: 'Reworking… {percent} %',
  stop: 'Stop',
  gain: 'Done {before} → {after} · -{delta}',
  added: ' · +{count} {name}',
  sameDone: 'Done {before} · 0:00 · {count} steps earlier',
  // Rework: a segment at 0 is left out.
  done: 'Done {before}',
  moved: ' · {count} moved',
  removed: ' · {count} removed',
  noGain: 'Done {before} · no gain',
  supplySuffix: ' · supply not checked',
  failed: 'Optimize failed. Build unchanged.',
  reworkFailed: 'Rework failed. Build unchanged.',
  requires: 'Add requirements',
  requiresTooltip: [
    'Adding a step also adds everything it needs first.',
    'Missing buildings and researches come before it, along with the Flux harvesters, merge inputs and supply buildings it needs to start.',
  ],
  // Before / After card (US-010, lot 7).
  beforeAfter: 'Before / After',
  before: 'Before',
  after: 'After',
  doneRow: 'Done',
  rank: '{name} #{rank}',
  first: '1st {name}',
  countAt: '{name} at {markers}',
  movedCount: '{count} moved',
  removedCount: '{count} removed',
  addedCount: '{count} added',
  // Lot 9: the copies of a production building in a build.
  buildingCount: '×{count}',
  missing: '-',
  undo: 'Undo',
  close: 'Close',
  // Lot 8: steps prioritized with ★ (targets in the code) and priorities (Kieirra 2026-11-30).
  targetRow: '★ {name}',
  target: 'Prioritize ★',
  removeTarget: 'Unprioritize ★',
  // Read by a screen reader with the step.
  prioritized: 'Prioritized',
  priorities: 'Priorities',
  targets: '★ Prioritized steps',
  reset: 'Reset',
  moveHandle: 'Move {name}',
  rankAnnounce: '{name}, {rank} of {count}',
} as const;
