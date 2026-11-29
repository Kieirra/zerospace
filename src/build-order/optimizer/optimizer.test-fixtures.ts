// Test fixtures only: a small build of the engine fixtures and its search problem.
import { BARRACKS, ENTITIES, HARVESTER, LAB, SENTINEL, WORKER, build, context, known, miscEntity, values } from '../engine/engine.fixtures.ts';
import { toProblem } from './optimizer.problem.ts';
import type { Build } from '../build-order.types.ts';
import type { ResolvedGameValues } from '../game-data/game-data.helpers.ts';

export const TALENT = miscEntity('talent/rich-veins', 'talent', [{ kind: 'grant', hexite: 100, flux: 0 }]);

// Barracks then Lab, a worker, a harvester and two Sentinels on the Barracks; a talent at 0:30.
export const OPENING: Build = build(
  [
    { uid: 's1', entityId: BARRACKS.id, at: 0 },
    { uid: 's2', entityId: LAB.id, at: 10 },
    { uid: 's3', entityId: TALENT.id, at: 30 },
  ],
  [
    { uid: 's4', entityId: WORKER.id },
    { uid: 's5', entityId: HARVESTER.id },
    { uid: 's6', entityId: SENTINEL.id, producerUid: 's1' },
    { uid: 's7', entityId: SENTINEL.id, at: 50 },
  ],
);

export const toTestProblem = (opening: Build = OPENING, overrides: Partial<ResolvedGameValues> = {}) =>
  toProblem(
    opening,
    context({ entities: [...ENTITIES, TALENT], values: values({ startingHexite: known(1000), startingFlux: known(1000), ...overrides }) }),
  );
