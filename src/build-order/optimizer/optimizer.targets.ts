import { toAllSteps } from '../build-editor/build-editor.helpers.ts';
import { toNeeds, toProvides, toStartingKeys } from './optimizer.repair.ts';
import type { Build, BuildEntity } from '../build-order.types.ts';
import type { SimulationContext } from '../engine/engine.types.ts';
import type { Need } from './optimizer.repair.ts';

// Entities the ★ targets of the build need (US-010, lot 8), by their chain of steps in the build: producer (or the
// building it is pinned on), requirements and groups of which one is enough (`requiresOneOf`), research location,
// merge inputs, and what each of those needs. A need met by one entity of the build only takes it at once; a need with
// several (a Barracks or a Bestiary) waits, since another target may bring one of them; the cheapest is taken only
// when nothing else is left to settle.
export const toTargetNeededIds = (build: Pick<Build, 'timed' | 'queued'>, context: SimulationContext): ReadonlySet<string> => {
  const problem = { context };
  const steps = toAllSteps(build).flatMap((step) => {
    const entity = context.catalog.get(step.entityId);
    return entity ? [{ step, entity }] : [];
  });
  const providers = new Map<string, Set<string>>();
  for (const { step, entity } of steps) {
    for (const key of toProvides(entity, step.uid)) providers.set(key, new Set([...(providers.get(key) ?? []), entity.id]));
  }
  const starting = new Set(toStartingKeys(problem));
  const needed = new Set<string>();
  const needs: Need[] = [];
  const take = (entity: BuildEntity, producerUid?: string) => {
    needed.add(entity.id);
    needs.push(...toNeeds(entity, producerUid, problem));
  };
  const toOptions = ({ keys }: Need) => [...new Set(keys.flatMap((key) => [...(providers.get(key) ?? [])]))];
  const isMet = (need: Need) => need.keys.some((key) => starting.has(key)) || toOptions(need).some((id) => needed.has(id));
  for (const { step, entity } of steps) if (step.targetRank !== undefined) take(entity, step.producerUid);
  for (;;) {
    const open = needs.filter((need) => !isMet(need) && toOptions(need).length > 0);
    if (open.length === 0) return needed;
    const forced = open.find((need) => toOptions(need).length === 1);
    const options = toOptions(forced ?? open[0]).flatMap((id) => context.catalog.get(id) ?? []);
    const cheapest = options.reduce((best, option) => (toCost(option) < toCost(best) ? option : best));
    take(cheapest);
  }
};

const toCost = ({ cost }: BuildEntity) => cost.hexite + cost.flux;
