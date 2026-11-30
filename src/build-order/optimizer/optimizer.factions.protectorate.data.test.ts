import { describe } from 'vitest';
import { BUILDS_BY_FACTION, itChecksEachCase, toPageCases } from './optimizer.factions.data-fixtures.ts';

// a loop of Commandos, a second Operating Tower, Reinforcements and the Cha'Kru Kingdom (US-010, lot 9).
describe('Optimize and Rework on Protectorate builds (US-010, lot 9)', () => {
  itChecksEachCase(toPageCases(BUILDS_BY_FACTION.protectorate));
});
