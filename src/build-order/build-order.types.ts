import type { ProductionCharges } from '../wiki/wiki-data.types.ts';

// ---- Catalog

export type SideKind = 'faction' | 'mercenary';

export type EntityCategory =
  | 'building'
  | 'transformation'
  | 'harvester'
  | 'unit'
  | 'research'
  | 'mercenary-building'
  | 'mercenary-unit'
  | 'hero'
  | 'talent'
  | 'event'
  // Xol unit obtained by merging others (data `mergedFrom`, US-009).
  | 'merge'
  // A Replicate copy of a Xol unit (US-009): only the engine makes such an entity, from its target.
  | 'replicate'
  // Turret installed on a Terror Tank or a Dreadnought of the Legion (data `turrets` of the unit): its lane is the one of
  // the unit, which is a building in the tool.
  | 'turret'
  // Molten form of one Xol unit, done at a Molten Core: no resource, it spends the energy of that Molten Core and marks the
  // unit.
  | 'molten';

export interface Side {
  id: string;
  kind: SideKind;
  name: string;
  accent: string;
  imageUrl?: string;
  heroIds: string[];
  // Heroes whose slug is shared by several factions (Marv, Mera).
  commonHeroIds: string[];
}

export interface HexiteBaseEconomy {
  kind: 'hexite-base';
  workers: number;
  hexitePerWorkerPerMin: number;
  workerSpawnSeconds: number;
  pitHexite: number;
  depletedRatePercent: number;
  // Rich Hexite spot (`(rich)` stats of the data): undefined when the data has none.
  rich?: RichHexite;
}

interface RichHexite {
  hexitePerWorkerPerMin: number;
  pitHexite: number;
}

export interface FluxHarvesterEconomy {
  kind: 'flux-harvester';
  fluxPerMin: number;
  harvestersPerNode: number;
}

export interface BuildEntity {
  id: string;
  sideId: string;
  kind: 'building' | 'unit' | 'hero' | 'upgrade' | 'talent' | 'event';
  category: EntityCategory;
  name: string;
  // "Kraegar + Krag'vorn" for dual heroes, otherwise name.
  displayName: string;
  hotkey?: string;
  imageUrl?: string;
  order?: number;
  // Cost of one production: a pack of `count` units.
  cost: { hexite: number; flux: number };
  count: number;
  // Supply of one production: data supply per unit × pack count (× unit count for a dual hero).
  supply: number;
  // buildTime ?? researchTime; null = unknown. 0 for a mercenary recruit (instant, spends a stack).
  duration: number | null;
  producedBy: string[];
  requires: string[];
  // Groups of which one id each is needed, besides `requires` (a recruit: one building of its tier, US-010).
  requiresOneOf?: string[][];
  appliesTo: string[];
  transformsInto?: string;
  exclusiveGroup?: string;
  // Building obtained by transforming another one (`upgradedFrom`).
  isVariant: boolean;
  // undefined = provides none; null = provides some, amount unknown.
  supplyProvided?: number | null;
  economy?: HexiteBaseEconomy | FluxHarvesterEconomy;
  // Mercenary building: stacks at completion, max and recharge seconds. undefined = not in the data.
  productionCharges?: ProductionCharges;
  // Talent: level of the talent tree; undefined otherwise.
  level?: number;
  // Misc steps only: card lines, already interpolated ('+2 Harvesters').
  effectLines?: string[];
  // Misc steps only: numbers resolved from the wiki values or game-data.misc.ts.
  effects?: MiscEffect[];
  // Event only: supply of the units it makes at once, from the wiki supply per unit. A Reinforcements waits until all
  // of it fits in the free supply.
  groupSupply?: number;
  // Merge only: units consumed at the start, one entry per input type (data `mergedFrom`).
  mergedFrom?: { entityId: string; count: number }[];
  // Energy of one Replicate copy of one unit (data `topbarEnergyCosts`); undefined = not replicable.
  replicateEnergy?: number;
  // Units owned at a time in game (PlayerOwnerLimit); warning only, the tool never loses units.
  ownerLimit?: number;
  // Building of a unit with turrets (Terror Tank, Dreadnought): turrets one such unit takes (data `maxTurrets`).
  maxTurrets?: number;
  // Molten form: the Molten Core energy it spends (`MOLTEN_ENERGY_COSTS`).
  moltenEnergy?: number;
  // Building with an energy reserve (Molten Core): its maximum (data `energy`), what it has when its construction ends
  // (data `startingEnergy`) and what it gets back a second (data `energyRegen`).
  energyMax?: number;
  energyStart?: number;
  energyRegen?: number;
}

export interface EffectTarget {
  categories?: EntityCategory[];
  entityIds?: string[];
}

// A cost or duration multiplier and the orders it changes.
export interface TargetMultiplier {
  target: EffectTarget;
  multiplier: number;
}

export type MiscEffect =
  | { kind: 'flux-income'; percent: number }
  | ({ kind: 'cost' } & TargetMultiplier)
  | ({ kind: 'duration' } & TargetMultiplier)
  | { kind: 'grant'; hexite: number; flux: number }
  // Harvesters per node of the faction harvester (Lore of Flux fills one Flux node).
  | { kind: 'spawn-harvesters' }
  // Free units at the effect tick; waitsForSupply: the whole group waits for free supply (Reinforcements).
  | { kind: 'spawn-units'; entityId: string; count: number; waitsForSupply: boolean }
  // One free unit each time an order of `trigger` finishes after the effect tick.
  | { kind: 'spawn-on-finish'; entityId: string; trigger: SpawnTrigger }
  | { kind: 'building-copies'; entityId: string; copies: number }
  // Producers of `entityIds` completed after the effect tick: more charges, faster recharge (Overclocked Production).
  | ({ kind: 'production-charges' } & ProductionChargesBoost);

export interface ProductionChargesBoost {
  entityIds: string[];
  maxDelta: number;
  currentDelta: number;
}

// faction-unit: a 'unit' order finished on an instance of a faction building (Unending Army, Kieirra 2026-11-20).
// recruit-at: a 'mercenary-unit' order finished on an instance of `producerId` (Hounds of War).
export type SpawnTrigger = { kind: 'faction-unit' } | { kind: 'recruit-at'; producerId: string };

export interface SideCatalog {
  side: Side;
  entities: BuildEntity[];
  // Wiki kinds by name key (`toNameKinds`): what a guide build order can cite.
  nameKinds: Record<string, string[]>;
}

export type BuildCatalog = Map<string, BuildEntity>;

type HeroOrigin = 'faction' | 'common' | 'mercenary';

export interface HeroPoolEntry {
  heroId: string;
  origin: HeroOrigin;
}

// ---- Build

// Lane id of the starting building in `producerUid` (Kieirra 2026-11-19).
export const BASE_UID = 'base';

// producerUid of a Replicate step (Kieirra 2026-11-20).
export const REPLICATE_UID = 'replicate';

// Rank of a step prioritized with ★ (US-010, lot 8): Optimize and Rework get rank 1 out first, a tie in build order.
interface Prioritized { targetRank?: number }

// Building, mercenary building, research, transformation: placed at a click time.
export interface TimedStep extends Prioritized {
  uid: string;
  entityId: string;
  // Click time, whole seconds, 0..HORIZON_SECONDS.
  at: number;
  // Transformation only: uid of the building TimedStep or BASE_UID; absent = Auto.
  producerUid?: string;
}

// Unit, harvester, Altar hero, mercenary recruit: made as soon as possible by a building.
export interface QueuedStep extends Prioritized {
  uid: string;
  entityId: string;
  // Uid of the building TimedStep or BASE_UID; absent = Auto.
  producerUid?: string;
  // Not released before, whole seconds; absent = as soon as possible (Kieirra 2026-11-19).
  at?: number;
  // Unit made again on its building until the end of the last step outside the loops (D6).
  repeat?: true;
  // Molten form linked to one unit step with the Molten button (Mazar 2026-12-02): it takes a unit of that step, never
  // another; absent = the oldest free unit of its type.
  unitUid?: string;
  // Replicate copy of a molten unit, chosen in its panel (Mazar 2026-12-02): it waits for a molten unit of its target
  // and pays twice the energy; absent = a unit not molten first, the cheaper.
  copyMolten?: true;
}

export interface Build {
  version: 3;
  // Steam build id when the build was created.
  dataVersion: string;
  factionId: string;
  mercenaryId: string | null;
  // Setup hero (free at 0:15).
  heroId: string | null;
  title: string;
  author: string;
  // Kept sorted by (at, uid number) by the reducer.
  timed: TimedStep[];
  // Order = production order.
  queued: QueuedStep[];
}

// ---- Link v3 (raw refs, resolved against the catalogs later)

// producerIndex: position in the encoded `timed`, -1 = base, null = Auto.
export interface BuildLinkTimed extends Prioritized {
  ref: string;
  at: number;
  producerIndex: number | null;
}

export interface BuildLinkQueued extends Prioritized {
  ref: string;
  producerIndex: number | null;
  at: number | null;
  repeat?: true;
  // Molten form linked to a unit (Mazar 2026-12-02): the index of that unit in the encoded `queued`.
  unitIndex?: number;
  // Replicate copy of a molten unit (Mazar 2026-12-02).
  copyMolten?: true;
}

export interface BuildLink {
  dataVersion: string;
  factionId: string;
  mercenaryId: string | null;
  heroRef: string | null;
  title: string;
  author: string;
  timed: BuildLinkTimed[];
  queued: BuildLinkQueued[];
}

export type DecodeResult = { status: 'invalid' } | { status: 'ok'; link: BuildLink };

export interface ResolvedBuild {
  build: Build;
  isDataVersionChanged: boolean;
  linkDataVersion: string;
}

export interface KnownSides {
  factionIds: string[];
  mercenaryIds: string[];
}

export type CatalogsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; faction: SideCatalog; mercenary: SideCatalog | null };
