import type { BuildEntity } from '../build-order.types.ts';
import type { ResolvedGameValues } from '../game-data/game-data.helpers.ts';
import type { GameRules } from '../rules/rules.data.ts';

export interface SimulationContext {
  // Faction + chosen mercenary.
  catalog: Map<string, BuildEntity>;
  // Used for the supply check (supplyProvided === null).
  factionEntities: BuildEntity[];
  startingBuildingId?: string;
  rules: GameRules;
  values: ResolvedGameValues;
  // `isSupplyChecked` of the values and faction entities, computed once: the supply cap reads it at every start pass.
  isSupplyChecked: boolean;
  // Setup hero pool of the faction and mercenary (`getHeroPool`).
  heroPoolIds: string[];
}

// requirement: a required building not finished yet; reserved: held behind an order that saves for its resources;
// units: a merge or a Replicate copy without the units it needs (US-009).
export type WaitReason = 'hexite' | 'flux' | 'supply' | 'producer-busy' | 'requirement' | 'reserved' | 'stack' | 'units';

export type Resource = 'hexite' | 'flux';

export interface OrderTiming {
  stepUid: string;
  entityId: string;
  // 0 for the step itself, then 1, 2… for the copies of its loop (same stepUid).
  occurrence: number;
  // Producing instance, or created instance for a building; null outside any queue.
  laneId: string | null;
  // Click time of a timed step, time it entered its building's queue for a unit; null: never.
  clickAt: number | null;
  startAt: number | null;
  endAt: number | null;
  // Seconds between click and start, by reason.
  waits: Partial<Record<WaitReason, number>>;
  // Merge (US-009): the units it took, by order that made them.
  inputs?: { stepUid: string; occurrence: number; laneId: string; readyAt: number; count: number }[];
  // Unit, merge or copy: the merges that took its units.
  takenBy?: { stepUid: string; startAt: number; count: number }[];
  // Merge that never starts: each input type, how many it needs, how many are free and which merges took the others.
  inputStatus?: { entityId: string; count: number; free: number; takenBy: { stepUid: string; startAt: number; count: number }[] }[];
  // Replicate copy: its top bar energy.
  energy?: number;
}

export interface StepTiming {
  stepUid: string;
  clickAt: number | null;
  startAt: number | null;
  endAt: number | null;
  laneId: string | null;
  diagnostics: Diagnostic[];
}

export type LaneGroup = 'building' | 'unit' | 'research' | 'mercenary' | 'hero';

export interface Lane {
  // 'lane:base' = starting base, else 'lane:<uid of the building step>'.
  id: string;
  // Current entity (after transformation).
  entityId: string;
  originalEntityId: string;
  // 'Barracks', 'Barracks #1' and 'Barracks #2' when there are several, by lane order.
  label: string;
  isStarting: boolean;
  // Start of construction (0 for the starting base).
  startAt: number;
  readyAt: number;
  idle: { from: number; to: number }[];
  // Mercenary building only.
  stacks?: StackGauge;
}

export interface StackGauge {
  max: number;
  // Initial stacks and recharge both known.
  isKnown: boolean;
  points: { t: number; count: number }[];
}

export interface SetupHero {
  entityId: string;
  at: number;
  supply: number;
}

export interface HeroSummary {
  setup: SetupHero | null;
}

export interface ResourceSample {
  t: number;
  hexite: number;
  flux: number;
  supplyUsed: number;
  supplyCap: number | null;
}

export type DiagnosticCode =
  | 'missing-requirement'
  | 'missing-producer'
  | 'duplicate-research'
  | 'duplicate-mercenary-building'
  | 'exclusive-research'
  | 'wrong-producer'
  | 'unknown-entity'
  | 'never-starts'
  | 'harvester-cap'
  | 'unknown-research-location'
  | 'unknown-duration'
  | 'unknown-producer'
  | 'supply-not-checked'
  | 'flux-nodes-unknown'
  | 'hero-not-in-pool'
  | 'hero-already-picked'
  | 'hero-duplicate'
  | 'hero-no-slot'
  | 'hero-not-buildable'
  | 'unknown-stack-rule'
  | 'duplicate-talent'
  | 'never-applies'
  | 'missing-merge-input'
  | 'owner-limit'
  | 'energy-not-checked';

export type DiagnosticSeverity = 'error' | 'warning' | 'info';

export interface Diagnostic {
  code: DiagnosticCode;
  severity: DiagnosticSeverity;
  message: string;
  stepUid?: string;
}

export interface SimulationResult {
  steps: StepTiming[];
  orders: OrderTiming[];
  lanes: Lane[];
  // One per whole second from 0 to ceil(endTime).
  samples: ResourceSample[];
  endTime: number;
  supply: { used: number; cap: number | null; isChecked: boolean };
  // All of them, global ones included.
  diagnostics: Diagnostic[];
  heroes: HeroSummary;
}
