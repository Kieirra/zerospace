import { describe } from 'vitest';
import { BUILDS_BY_FACTION, itChecksEachCase, toPageCases } from './optimizer.factions.data-fixtures.ts';

// a loop of Thralls, a Garrison Tower, Improved Conduits and the Free Corsairs (US-010, lot 9).
describe('Optimize and Rework on Legion builds (US-010, lot 9)', () => {
  itChecksEachCase(toPageCases(BUILDS_BY_FACTION.legion));
});
