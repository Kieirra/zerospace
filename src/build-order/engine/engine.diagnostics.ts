import { formatAmount, formatClock, formatSupply, joinNames } from '../build-order.helpers.ts';
import { RESOURCE_NAMES } from './engine.constants.ts';
import type { Diagnostic, DiagnosticCode, DiagnosticSeverity, Resource } from './engine.types.ts';

export type NeverStartsCause =
  | { kind: 'resource'; resource: Resource; amount: number }
  | { kind: 'supply'; used: number; cap: number }
  | { kind: 'producer' }
  | { kind: 'no-producer' }
  | { kind: 'requirement' }
  | { kind: 'earlier-order' }
  | { kind: 'stack' }
  // A merge without its inputs, a Replicate copy without a free target (US-009).
  // `molten`: how many of the missing units a molten form took (Mazar 2026-12-02).
  | { kind: 'units'; missing: { name: string; count: number; molten?: number }[] }
  | { kind: 'replicate-target'; name: string }
  // A molten form without a unit not molten yet (Mazar 2026-11-21).
  | { kind: 'molten-target'; name: string }
  // A molten form waiting for Molten Core energy (Mazar 2026-12-02).
  | { kind: 'molten-energy' };

const DIAGNOSTIC_SEVERITY: Record<DiagnosticCode, DiagnosticSeverity> = {
  'missing-requirement': 'error',
  'missing-producer': 'error',
  'duplicate-research': 'error',
  'exclusive-research': 'error',
  'duplicate-mercenary-building': 'error',
  'wrong-producer': 'error',
  'unknown-entity': 'error',
  'never-starts': 'error',
  'harvester-cap': 'error',
  'turret-slots': 'error',
  'hero-not-in-pool': 'error',
  'hero-already-picked': 'error',
  'hero-duplicate': 'error',
  'hero-no-slot': 'error',
  'hero-not-buildable': 'error',
  'duplicate-talent': 'error',
  'never-applies': 'error',
  'missing-merge-input': 'error',
  'owner-limit': 'warning',
  'unknown-stack-rule': 'warning',
  'unknown-research-location': 'warning',
  'unknown-duration': 'warning',
  'unknown-producer': 'warning',
  'supply-not-checked': 'info',
  'flux-nodes-unknown': 'info',
  'energy-not-checked': 'info',
};

export const missingRequirement = (names: string[], conjunction: 'or' | 'and') =>
  toDiagnostic('missing-requirement', `Requires ${joinNames(names, conjunction)}.`);

export const missingProducer = (names: string[]) =>
  toDiagnostic('missing-producer', `No ${joinNames(names, 'or')} to produce this.`);

export const wrongProducer = (name: string) => toDiagnostic('wrong-producer', `${name} can't make this unit.`);

// Times in seconds: the click time of the first one (Kieirra 2026-11-19, no step numbers any more).
export const duplicateResearch = (at: number) => toDiagnostic('duplicate-research', `Already researched at ${formatClock(at)}.`);

// The researches of the group already in the build, in time order; at most `limit` of them (World Forge: 3, US-009).
export const exclusiveResearch = (others: { name: string; at: number }[], limit: number) =>
  toDiagnostic(
    'exclusive-research',
    limit === 1 ? `Only one of this group: ${others[0]?.name} is already at ${formatClock(others[0]?.at ?? 0)}.` : toGroupLimitText(others, limit),
  );

export const toGroupLimitText = (others: { name: string }[], limit: number) =>
  `At most ${limit} of this group: ${joinNames(others.map(({ name }) => name), 'and')} are already in the build.`;

export const duplicateMercenaryBuilding = (name: string, copies: number, at: number) =>
  toDiagnostic(
    'duplicate-mercenary-building',
    `${copies === 1 ? 'Only one' : `At most ${copies}`} ${name} per match: already built at ${formatClock(at)}.`,
  );

export const duplicateTalent = () => toDiagnostic('duplicate-talent', 'Already in the build.');

// A Reinforcements whose group never fits in the free supply (US-008).
export const neverApplies = (supply: number) =>
  toDiagnostic('never-applies', `Never applies: not enough free supply for ${formatSupply(supply)}.`);

// A merge or a copy whose tier 1 unit no building of the build makes (US-009): kept in the build, in error.
export const missingMergeInput = (name: string, producerNames: string[]) =>
  toDiagnostic('missing-merge-input', `Needs ${name}: no ${joinNames(producerNames, 'or')} in the build.`);

export const ownerLimit = (name: string, limit: number) =>
  toDiagnostic('owner-limit', `${limit} ${name} at a time in game: the tool never loses units.`);

export const energyNotChecked = (total: number) =>
  toDiagnostic('energy-not-checked', `Top bar energy not checked: ${formatAmount(total)} spent by Replicate.`);


export const unknownEntity = () => toDiagnostic('unknown-entity', 'Not in the current game data.');

export const neverStarts = (cause: NeverStartsCause) => toDiagnostic('never-starts', `Never starts: ${toCause(cause)}.`);

export const harvesterCap = (max: number, nodes: number, perNode: number) =>
  toDiagnostic(
    'harvester-cap',
    `Harvester limit reached: at most ${max} (${nodes} Flux nodes × ${perNode} per node), extra harvesters are ignored.`,
  );

// More turrets than the units of the build take (Terror Tank 4, Dreadnought 2): the extra ones never start.
export const turretSlots = (unitName: string, units: number, max: number) =>
  toDiagnostic(
    'turret-slots',
    units === 0
      ? `No ${unitName} to install it on.`
      : `Turret limit reached: ${units} ${unitName} × ${max} turrets, no place left for this one.`,
  );

// A turret pinned on a unit whose places are all taken (Mazar 2026-11-21): it never starts. Wording of Mazar 2026-12-02.
export const turretUnitFull = (unitLabel: string, max: number) => toDiagnostic('turret-slots', `${unitLabel} is full (${max}/${max}).`);

export const unknownResearchLocation = () =>
  toDiagnostic('unknown-research-location', 'Research location unknown: timing not checked.');

export const unknownDuration = () => toDiagnostic('unknown-duration', 'Build time unknown: counted as 0:00.');

export const unknownProducer = () => toDiagnostic('unknown-producer', 'Production rule unknown: timing not checked.');

export const supplyNotChecked = () =>
  toDiagnostic('supply-not-checked', 'Supply cap unknown for this faction: supply is not checked.');

export const fluxNodesUnknown = (harvesterCount: number) =>
  toDiagnostic(
    'flux-nodes-unknown',
    `Flux nodes per base unknown: all ${harvesterCount} harvesters are counted as mining.`,
  );

export const heroNotInPool = (setupAt: number) =>
  toDiagnostic('hero-not-in-pool', `Hero not available with this faction and mercenary: no hero at ${formatClock(setupAt)}.`);

export const heroAlreadyPicked = (setupAt: number) =>
  toDiagnostic('hero-already-picked', `Already picked at match start: it spawns at your base at ${formatClock(setupAt)}.`);

// The time of the first one is known after the simulation: `withHeroStart` fills it.
export const heroDuplicate = () => toDiagnostic('hero-duplicate', 'Already built.');

export const withHeroStart = (diagnostic: Diagnostic, startAt: number | null) =>
  diagnostic.code === 'hero-duplicate' && startAt !== null
    ? { ...diagnostic, message: `Already built at ${formatClock(startAt)}.` }
    : diagnostic;

export const heroNoSlot = (max: number) => toDiagnostic('hero-no-slot', `No hero slot left: ${max} heroes at most.`);

export const heroNotBuildable = () =>
  toDiagnostic('hero-not-buildable', 'Heroes are picked at match start for this faction.');



export const unknownStackRule = (max: number) =>
  toDiagnostic(
    'unknown-stack-rule',
    `Stack recharge unknown: more than ${max} recruits from one building may not be possible.`,
  );

export const withStep = (diagnostic: Diagnostic, stepUid: string): Diagnostic => ({ ...diagnostic, stepUid });

const toDiagnostic = (code: DiagnosticCode, message: string): Diagnostic => ({
  code,
  severity: DIAGNOSTIC_SEVERITY[code],
  message,
});

const toCause = (cause: NeverStartsCause) => {
  switch (cause.kind) {
    case 'resource':
      return `needs ${formatAmount(cause.amount)} more ${RESOURCE_NAMES[cause.resource]} and nothing produces it`;
    case 'supply':
      return `no supply left (${cause.used}/${cause.cap})`;
    case 'producer':
      return 'its building is never free';
    case 'no-producer':
      return 'its building is never ready';
    case 'requirement':
      return 'a required building is never ready';
    case 'earlier-order':
      return 'held behind an order that never starts';
    case 'stack':
      return 'never a mercenary slot';
    case 'units':
      return `${joinNames(cause.missing.map(({ name, count }) => `${count} ${name}`), 'and')} missing${toTurnedMolten(cause.missing)}`;
    case 'replicate-target':
      return `no ${cause.name} to replicate`;
    case 'molten-target':
      return `no ${cause.name} left to make molten`;
    case 'molten-energy':
      return 'never enough Molten Core energy';
  }
};

// ' (1 turned Molten)', or by name when the merge misses several unit types: ' (1 Xyther turned Molten)'.
const toTurnedMolten = (missing: { name: string; count: number; molten?: number }[]) => {
  const turned = missing.flatMap(({ name, molten }) => (molten ? [{ name, molten }] : []));
  if (turned.length === 0) return '';
  const counts = missing.length === 1 ? turned.map(({ molten }) => `${molten}`) : turned.map(({ name, molten }) => `${molten} ${name}`);
  return ` (${joinNames(counts, 'and')} turned Molten)`;
};
