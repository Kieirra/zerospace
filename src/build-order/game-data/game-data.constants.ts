import type { ProductionCharges } from '../../wiki/wiki-data.types.ts';

// Game values the wiki extraction does not give. value null = unknown; fallback = provisional value (null = not checked).
export interface GameValue<T> {
  label: string;
  value: T | null;
  bySide?: Partial<Record<string, T | null>>;
  fallback: T | null;
  owner: 'Kieirra' | 'Mazar';
}

export interface HeroOverride {
  displayName?: string;
  unitCount?: number;
}

// PO1: confirmed by Mazar 2026-11-11.
export const STARTING_HEXITE: GameValue<number> = { label: 'Starting Hexite', value: 150, fallback: 150, owner: 'Mazar' };

// PO1: confirmed by Mazar 2026-11-11.
export const STARTING_FLUX: GameValue<number> = { label: 'Starting Flux', value: 0, fallback: 0, owner: 'Mazar' };

// PO2: confirmed by Mazar 2026-11-11, 'full' = `Workers` of the base economy.
export const STARTING_HEXITE_WORKERS: GameValue<number | 'full'> = {
  label: 'Starting workers',
  value: 'full',
  fallback: 'full',
  owner: 'Mazar',
};

// PO3: confirmed by Mazar 2026-11-13: a match starts at 0 / 15 supply with only the main base, for every faction.
// A second main base adds nothing; only the supply buildings (Supply Platform and its equivalents) do.
export const STARTING_SUPPLY: GameValue<number> = { label: 'Starting supply', value: 15, fallback: 15, owner: 'Mazar' };

// PO4: confirmed by Mazar 2026-11-14: supply is capped at 200 for every faction. Raw value kept here until the data
// of Kieirra gives it; then read it from `data/wiki/` and drop this constant.
export const SUPPLY_CAP: GameValue<number> = { label: 'Supply cap', value: 200, fallback: 200, owner: 'Mazar' };

// PO6: 0 measured in a Versus game (Kieirra 2026-11-20): 1030 Hexite at 2:00 at level 0 and 2158 at 4:30 at level 1,
// mining only. The HQ ResourceDripComponent of the game files is not on the Versus starting bases.
export const PASSIVE_HEXITE_PER_MIN: GameValue<number> = { label: 'Passive Hexite', value: 0, fallback: 0, owner: 'Mazar' };

// PO6: out of scope (Mazar 2026-11-11), income tied to XP levels.
export const PASSIVE_FLUX_PER_MIN: GameValue<number> = { label: 'Passive Flux', value: 0, fallback: 0, owner: 'Mazar' };

// Mercenary stacks: since Steam build 26626645 every mercenary building gives them in the data (`productionCharges`:
// 1 at completion, 4 max, +1 every 90 s). The three values below are only the fallback for a building without them.
// Confirmed 2026-11-06.
export const MERCENARY_MAX_STACKS: GameValue<number> = { label: 'Mercenary stacks', value: 4, fallback: 4, owner: 'Mazar' };

// PO7: fallback only, stacks when the mercenary building completes.
export const MERCENARY_INITIAL_STACKS: GameValue<number> = {
  label: 'Initial mercenary stacks',
  value: null,
  fallback: 4,
  owner: 'Kieirra',
};

// PO7: fallback only, recharge time of a stack.
export const MERCENARY_STACK_RECHARGE_SECONDS: GameValue<number> = {
  label: 'Mercenary stack recharge',
  value: null,
  fallback: null,
  owner: 'Kieirra',
};

// PO9: confirmed by Mazar 2026-11-11, max harvesters = nodes × `Harvesters per node`.
export const MAX_FLUX_NODES: GameValue<number> = { label: 'Flux nodes', value: 4, fallback: 4, owner: 'Mazar' };

// PO5: building id → supply provided, when the data does not give the amount. Empty since Steam build 26626645:
// `supplyProvided` is in the data for every supply building (Xol Power Core 8).
export const SUPPLY_PROVIDED_OVERRIDES: Record<string, number> = {};

// PO8: upgrade id → building id where it is researched, when the data cannot tell.
// Protectorate (Mazar 2026-11-12): research for Barracks units is done in the Research Lab, research for
// Assembly Plant, War Foundry and Skydock units in the Mechanical Research Lab. Only the upgrades that require both labs
// need an entry; the others already require a single lab.
export const RESEARCH_LOCATIONS: Record<string, string> = {
  'protectorate/upgrade/eagle-tactics': 'protectorate/building/research-lab',
  'protectorate/upgrade/overpressure-nozzle': 'protectorate/building/research-lab',
  'protectorate/upgrade/retribution-protocol': 'protectorate/building/research-lab',
  // The Legion (Kieirra 2026-11-19): hero upgrades in the Armory, unit upgrades in the Citadel, even when they also
  // require the Terror Tower.
  'the-legion/upgrade/beast-tamer': 'the-legion/building/armory',
  'the-legion/upgrade/burning-fireball': 'the-legion/building/armory',
  'the-legion/upgrade/explosive-warhead': 'the-legion/building/armory',
  'the-legion/upgrade/fast-fireball': 'the-legion/building/armory',
  'the-legion/upgrade/one-life-for-another': 'the-legion/building/armory',
  'the-legion/upgrade/wake-of-fire': 'the-legion/building/armory',
  'the-legion/upgrade/performance-enhancers': 'the-legion/building/citadel',
  'the-legion/upgrade/performance-enhancers-steelsworn': 'the-legion/building/citadel',
  // Grell, deduced from the data on 2026-11-19, to be confirmed by Kieirra: where the other upgrades of the same unit are
  // researched (Lasher, Stinger, Mandragora in the Young Canopy; Keeper, Harbinger in the Synapse Canopy).
  'grell/upgrade/camouflage': 'grell/building/young-canopy',
  'grell/upgrade/dissolving-venom': 'grell/building/young-canopy',
  'grell/upgrade/endorphic-frenzy': 'grell/building/young-canopy',
  'grell/upgrade/pouncing-reflex': 'grell/building/young-canopy',
  'grell/upgrade/take-flight': 'grell/building/young-canopy',
  'grell/upgrade/accelerated-mitosis': 'grell/building/synapse-canopy',
  'grell/upgrade/hemal-vents': 'grell/building/synapse-canopy',
};

// Xol molten forms (Mazar 2026-11-21): done at a Molten Core on one unit, never merged afterwards. Each Molten Core has its
// own energy reserve (`energy`, `startingEnergy` and `energyRegen` of the data); the energy gained when an enemy dies on it
// stays out of the tool.
export const MOLTEN_SITE_ID = 'the-xol/building/molten-core';

// Molten Core energy a molten form spends, by unit (Mazar 2026-11-21): only the tier 1 units can be molten. A Roller
// comes out in a pack of 2: the game counts 50 per Roller.
export const MOLTEN_ENERGY_COSTS: Record<string, number> = {
  'the-xol/unit/roller': 50,
  'the-xol/unit/xyther': 100,
  'the-xol/unit/spectron': 100,
};

// Seconds between two gains of Molten Core energy (observed in game by Mazar, 2026-12-02; not in the data), counted from
// the form that took a full Molten Core below its max: each one gives this many seconds of `energyRegen` at once.
export const MOLTEN_CORE_ENERGY_PULSE_SECONDS = 3;

// The time a unit spends in the Molten Core to become molten: 3 s, observed in game by Mazar (2026-12-02; not in the
// data). The energy is taken when the unit walks in, at the start.
export const MOLTEN_DURATION_SECONDS: GameValue<number> = { label: 'Molten form time', value: 3, fallback: 0, owner: 'Mazar' };

// Faction id → buildings one of which a mercenary building requires. Every RI_MercBuilding_* of the game files has
// RequiredBuildingsTags Building.Supply (Steam build 26864440): the buildings of the faction tagged Building.Supply. The
// extraction matches the tags inside a side only, so `data/wiki/` gives a mercenary building no requirement.
export const MERCENARY_BUILDING_REQUIRES: Record<string, string[]> = {
  protectorate: ['protectorate/building/supply-platform', 'protectorate/building/sensor-platform', 'protectorate/building/turret-platform'],
  grell: ['grell/building/nourishing-pod'],
  'the-legion': ['the-legion/building/idal-conduit'],
  'the-xol': ['the-xol/building/power-core'],
};

export type MercenaryTier = 1 | 2 | 3;

// Mercenary unit id → tier. Each RI of a recruit has RequiredBuildingsTags Research.Requirements.MercUnlock<tier> (Steam
// build 26864440); the Valkaru Beast has none. The extraction does not carry the tag, so `data/wiki/` gives a recruit
// no requirement.
export const MERCENARY_UNIT_TIERS: Record<string, MercenaryTier> = {
  'arandi/unit/arandi-asterion': 1,
  'arandi/unit/arandi-phoenix-guard': 1,
  'arandi/unit/arandi-ethermancer': 2,
  'arandi/unit/arandi-judgement': 2,
  'arandi/unit/arandi-chronowarper': 3,
  'chakru-kingdom/unit/chakru-chaski': 1,
  'chakru-kingdom/unit/chakru-clakjaw': 1,
  'chakru-kingdom/unit/chakru-ghost-crab': 1,
  'chakru-kingdom/unit/chakru-pako': 1,
  'chakru-kingdom/unit/chakru-saqchi': 2,
  'chakru-kingdom/unit/chakru-hatun': 3,
  'endari/unit/endari-needler': 1,
  'endari/unit/endari-shade': 1,
  'endari/unit/endari-shadow-leech': 1,
  'endari/unit/endari-wyrm': 2,
  'endari/unit/endari-devourer': 3,
  'free-corsairs/unit/corsair-deadeye': 1,
  'free-corsairs/unit/corsair-raider': 1,
  'free-corsairs/unit/corsair-rover': 1,
  'free-corsairs/unit/corsair-hovercraft': 2,
  'free-corsairs/unit/corsair-flamer': 3,
  'marran/unit/marran-pulse-skimmer': 1,
  'marran/unit/marran-sharpshooter': 1,
  'marran/unit/marran-badger': 2,
  'marran/unit/marran-heavy-trooper': 2,
  'marran/unit/marran-halo-tank': 3,
  'valkaru/unit/valkaru-hound': 1,
  'valkaru/unit/valkaru-shock-trooper': 1,
  'valkaru/unit/valkaru-mortar-brute': 2,
  'valkaru/unit/valkaru-tow-bot': 2,
  'valkaru/unit/valkaru-flame-walker': 3,
};

// Faction id → tier → buildings one of which a recruit of that tier requires: the buildings of the faction whose
// GameplayTags hold Research.Requirements.MercUnlock<tier> (Steam build 26864440). No transformed building carries one.
export const MERCENARY_TIER_BUILDINGS: Record<string, Record<MercenaryTier, string[]>> = {
  protectorate: {
    1: ['protectorate/building/barracks'],
    2: ['protectorate/building/assembly-plant', 'protectorate/building/skydock'],
    3: ['protectorate/building/war-foundry'],
  },
  grell: {
    1: ['grell/building/broodwomb'],
    2: ['grell/building/incubator'],
    3: ['grell/building/elderwomb'],
  },
  'the-legion': {
    1: ['the-legion/building/barracks', 'the-legion/building/bestiary'],
    2: ['the-legion/building/citadel'],
    3: ['the-legion/building/terror-tower'],
  },
  'the-xol': {
    1: ['the-xol/building/gyroforge', 'the-xol/building/spectral-foundry', 'the-xol/building/xyther-assembler'],
    2: ['the-xol/building/molten-core'],
    3: ['the-xol/building/world-forge'],
  },
};

// Dual heroes, confirmed by Mazar.
export const HERO_OVERRIDES: Record<string, HeroOverride> = {
  'the-legion/hero/kraegar': { displayName: "Kraegar + Krag'vorn" },
  'valkaru/hero/mondar-and-torq': { unitCount: 2 },
};

// Xol producers (US-009). initial and recharge: NovaProduction of Building_Xol_MP_*Producer (build 26680201). max 4:
// absent from the assets, Kieirra 2026-11-20, provisional. A charge makes the unit at once.
const XOL_PRODUCTION_CHARGES: ProductionCharges = { initial: 1, max: 4, recharge: 35 };
export const PRODUCTION_CHARGES_OVERRIDES: Record<string, ProductionCharges> = {
  'the-xol/building/gyroforge': XOL_PRODUCTION_CHARGES,
  'the-xol/building/spectral-foundry': XOL_PRODUCTION_CHARGES,
  'the-xol/building/xyther-assembler': XOL_PRODUCTION_CHARGES,
};

// PlayerOwnerLimit of the assets (build 26680201): units owned at a time.
export const UNIT_OWNER_LIMITS: Record<string, number> = {
  'the-xol/unit/paradox': 1,
  'the-xol/unit/cataclyst': 1,
};

// World Forge: Only 3 upgrade types can be researched. Any other exclusive group allows one.
export const EXCLUSIVE_GROUP_LIMITS: Record<string, number> = { 'Research.T1': 3 };

// TopbarAbility_Xol_MP_Replicate: copy stunned 16 s.
export const REPLICATE_STUN_SECONDS: GameValue<number> = { label: 'Replicate stun', value: 16, fallback: 16, owner: 'Kieirra' };

// Replicate on a molten unit costs twice its top bar energy (patch of 2026-08-11, checked by Mazar 2026-11-21).
export const MOLTEN_REPLICATE_ENERGY_MULTIPLIER = 2;

// Topbar ability whose energy each Xol unit gives (`topbarEnergyCosts`); its id stands for every copy in a ```bo block.
export const REPLICATE_TOPBAR_ID = 'the-xol/topbar/replicate';
export const REPLICATE_NAME = 'Replicate';

// Merges of the Units tab, in the game menu order (Kieirra 2026-11-20): the data gives them all the same `order`.
export const MERGE_ORDER = [
  'the-xol/unit/echo',
  'the-xol/unit/gravitron',
  'the-xol/unit/defiant',
  'the-xol/unit/aegis',
  'the-xol/unit/synapse',
  'the-xol/unit/eradicator',
  'the-xol/unit/paradox',
  'the-xol/unit/cataclyst',
];
