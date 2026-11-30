import { describe } from 'vitest';
import { BUILDS_BY_FACTION, itChecksEachCase, toPageCases } from './optimizer.factions.data-fixtures.ts';

// a loop of Stingers, a Bloomwell, Rapid Germination, the Endari and the Valkaru (US-010, lot 9).
describe('Optimize and Rework on Grell builds (US-010, lot 9)', () => {
  itChecksEachCase(toPageCases(BUILDS_BY_FACTION.grell));
});
