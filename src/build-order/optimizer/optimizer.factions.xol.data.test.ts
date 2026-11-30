import { describe } from 'vitest';
import { BUILDS_BY_FACTION, itChecksEachCase, toPageCases } from './optimizer.factions.data-fixtures.ts';

// a loop of Xythers, a World Engine, an Echo merged then replicated, the Arandi and the Marran (US-010, lot 9).
describe('Optimize and Rework on Xol builds (US-010, lot 9)', () => {
  itChecksEachCase(toPageCases(BUILDS_BY_FACTION.xol));
});
