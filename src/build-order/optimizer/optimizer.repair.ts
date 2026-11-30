import { isBuildingCategory, toStepKind } from '../build-order.helpers.ts';
import { BASE_UID } from '../build-order.types.ts';
import { toRequirementGroups } from '../engine/engine.analysis.ts';
import { getResearchLocation } from '../engine/engine.research-location.ts';
import { MAX_ADDED_PRODUCERS } from './optimizer.constants.ts';
import { isAddedKey, isAddedProducer, isRemovedGene, toGeneStep } from './optimizer.genome.ts';
import type { BuildEntity } from '../build-order.types.ts';
import type { Problem } from './optimizer.problem.ts';
import type { Gene } from './optimizer.types.ts';

// Before each simulation (US-010): the added steps over their limits leave, each step goes after what it needs (its
// producer, requirements, research location, merge inputs), and a supply building comes before the unit that would pass
// the cap. A chained step waiting for something placed after it would hold the whole chain. Only the free genes move:
// the anchors keep their order. With Rework, an entity keeps one step at least, and an added producer building without a
// unit leaves (lot 9).
export const repair = (genome: Gene[], problem: Problem) => {
  const ordered = orderByNeeds(dropExcess(withOneLeft(genome, problem), problem), problem);
  return problem.supply ? withSupply(ordered, problem) : ordered;
};

export interface Need {
  keys: string[];
  count: number;
}

interface GeneLinks {
  gene: Gene;
  provides: string[];
  needs: Need[];
}

// Rework: the first removed step of an entity that keeps one, with none left, comes back (a crossover may remove both
// copies). An entity no ★ target needs may leave whole (lot 8).
const withOneLeft = (genome: Gene[], problem: Problem) => {
  if (problem.removableUids.size === 0) return genome;
  const entityOf = (uid: string) => problem.steps.get(uid)?.step.entityId;
  const kept = new Set(genome.flatMap((gene) => (gene.kind === 'added' || isRemovedGene(gene) ? [] : [entityOf(gene.uid)])));
  return genome.map((gene): Gene => {
    const entityId = gene.kind === 'free' ? entityOf(gene.uid) : undefined;
    if (gene.kind !== 'free' || !isRemovedGene(gene) || kept.has(entityId) || !problem.keptEntityIds.has(entityId ?? '')) return gene;
    kept.add(entityOf(gene.uid));
    return { kind: 'free', uid: gene.uid };
  });
};

// An added unit pinned on a removed building or on an added producer building past MAX_ADDED_PRODUCERS leaves too, as
// does a copy of a building Rework removes a step of, with its units: removing one and copying it brings nothing. The
// units count against their own limit; an added producer building left without a unit leaves last.
const dropExcess = (genome: Gene[], { additions, steps }: Problem) => {
  let added = 0;
  let harvesters = 0;
  let units = 0;
  const removedUids = new Set(genome.flatMap((gene) => (gene.kind === 'free' && isRemovedGene(gene) ? [gene.uid] : [])));
  const producerKeys = genome.filter(isAddedProducer).map(({ key }) => key);
  for (const key of producerKeys.slice(MAX_ADDED_PRODUCERS)) removedUids.add(key);
  const removedIds = new Set([...removedUids].map((uid) => steps.get(uid)?.step.entityId));
  for (const { entityId, key } of genome.filter(isAddedProducer)) if (removedIds.has(entityId)) removedUids.add(key);
  const kept = genome.filter((gene) => {
    if (gene.kind !== 'added') return true;
    if (gene.producerUid !== undefined && removedUids.has(gene.producerUid)) return false;
    if (gene.key !== undefined && removedUids.has(gene.key)) return false;
    const isHarvester = gene.entityId === additions.harvester?.entityId;
    const isUnit = !isHarvester && gene.entityId !== additions.supplyId && gene.key === undefined;
    if (added >= additions.maxCount || (isHarvester && harvesters >= (additions.harvester?.room ?? 0))) return false;
    if (isUnit && units >= additions.maxUnitCount) return false;
    added += 1;
    if (isHarvester) harvesters += 1;
    if (isUnit) units += 1;
    return true;
  });
  return withoutIdleProducers(kept);
};

// An added producer building no unit is pinned on, and the units pinned on an added producer building gone.
const withoutIdleProducers = (genome: Gene[]) => {
  const pinned = new Set(genome.flatMap((gene) => (gene.kind === 'added' && gene.producerUid !== undefined ? [gene.producerUid] : [])));
  const placed = new Set(genome.filter(isAddedProducer).map(({ key }) => key));
  return genome.filter((gene) => {
    if (isAddedProducer(gene)) return pinned.has(gene.key);
    return gene.kind !== 'added' || gene.producerUid === undefined || !isAddedKey(gene.producerUid) || placed.has(gene.producerUid);
  });
};

// Stable: a step whose needs are met keeps its place. A free gene waiting goes right after the last step it needs; an
// anchor never waits, the free genes it needs move right before it. A need nothing of the build meets is left to the
// simulation.
const orderByNeeds = (genome: Gene[], problem: Problem) => {
  const counts = new Map<string, number>(toStartingKeys(problem).map((key) => [key, 1]));
  const links = withReachableNeeds(
    genome.map((gene) => toLinks(gene, problem)),
    counts,
  );
  const placed: Gene[] = [];
  const done = new Set<GeneLinks>();
  const isMet = ({ keys, count }: Need) => keys.reduce((total, key) => total + (counts.get(key) ?? 0), 0) >= count;
  const isReady = ({ needs }: GeneLinks) => needs.every(isMet);
  const place = (link: GeneLinks) => {
    placed.push(link.gene);
    done.add(link);
    for (const key of link.provides) counts.set(key, (counts.get(key) ?? 0) + 1);
  };
  const waiting: GeneLinks[] = [];
  const placeWaiting = () => {
    let ready = waiting.find((link) => !done.has(link) && isReady(link));
    while (ready) {
      place(ready);
      ready = waiting.find((link) => !done.has(link) && isReady(link));
    }
  };
  // A free gene not placed yet, ready, that meets a need of the anchor still unmet.
  const toProvider = (anchor: GeneLinks, free: GeneLinks[]) =>
    free.find(
      (link) => !done.has(link) && isReady(link) && anchor.needs.some((need) => !isMet(need) && need.keys.some((key) => link.provides.includes(key))),
    );
  links.forEach((link, index) => {
    if (done.has(link)) return;
    if (link.gene.kind !== 'anchor' && !isReady(link)) {
      waiting.push(link);
      return;
    }
    if (link.gene.kind === 'anchor') {
      const free = [...waiting, ...links.slice(index + 1).filter(({ gene }) => gene.kind !== 'anchor')];
      for (let provider = toProvider(link, free); provider; provider = toProvider(link, free)) place(provider);
    }
    place(link);
    placeWaiting();
  });
  return [...placed, ...waiting.filter((link) => !done.has(link)).map(({ gene }) => gene)];
};

// Walks the cap as the steps come: when a step would pass it, the next free supply building moves before it, else one is
// added.
const withSupply = (genome: Gene[], problem: Problem) => {
  const supply = problem.supply;
  if (!supply) return genome;
  const genes = [...genome];
  let provided = 0;
  let used = supply.heroSupply;
  let added = genes.filter(({ kind }) => kind === 'added').length;
  for (let index = 0; index < genes.length; index += 1) {
    const { entity } = toGeneStep(genes[index], problem);
    const extra = entity ? toSupplyUse(entity) : 0;
    const cap = Math.min(supply.cap, supply.starting + provided);
    if (extra > 0 && used + extra > cap) {
      const later = genes.findIndex(
        (gene, other) => other > index && gene.kind !== 'anchor' && toProvidedSupply(toGeneStep(gene, problem).entity) > 0,
      );
      if (later !== -1) {
        genes.splice(index, 0, ...genes.splice(later, 1));
        index -= 1;
        continue;
      }
      if (problem.additions.supplyId && added < problem.additions.maxCount) {
        genes.splice(index, 0, { kind: 'added', entityId: problem.additions.supplyId });
        added += 1;
        index -= 1;
        continue;
      }
    }
    provided += toProvidedSupply(entity);
    used += extra;
  }
  return genes;
};

export const toStartingKeys = ({ context }: Pick<Problem, 'context'>) => [
  `u:${BASE_UID}`,
  ...(context.startingBuildingId ? [`e:${context.startingBuildingId}`] : []),
];

// A need no step meets is dropped; one met fewer times than asked asks what the build holds.
const withReachableNeeds = (links: GeneLinks[], starting: ReadonlyMap<string, number>) => {
  const totals = new Map(starting);
  for (const { provides } of links) for (const key of provides) totals.set(key, (totals.get(key) ?? 0) + 1);
  return links.map((link) => ({
    ...link,
    needs: link.needs.flatMap(({ keys, count }) => {
      const reachable = keys.reduce((total, key) => total + (totals.get(key) ?? 0), 0);
      return reachable === 0 ? [] : [{ keys, count: Math.min(count, reachable) }];
    }),
  }));
};

const toLinks = (gene: Gene, problem: Problem): GeneLinks => {
  const { entity, producerUid, uid } = toGeneStep(gene, problem);
  if (!entity) return { gene, provides: [], needs: [] };
  return { gene, provides: toProvides(entity, uid), needs: toNeeds(entity, producerUid, problem) };
};

// Keys a step meets: `e:` its entity (a transformation: the building it gives), `u:` its uid (a building).
export const toProvides = (entity: BuildEntity, uid?: string) => {
  if (isBuildingCategory(entity)) return [`e:${entity.id}`, ...(uid ? [`u:${uid}`] : [])];
  if (entity.category === 'transformation') return entity.transformsInto ? [`e:${entity.transformsInto}`] : [];
  return toStepKind(entity) === 'queued' ? [`e:${entity.id}`] : [];
};

// What a step waits for, each need met by `count` steps among its keys.
export const toNeeds = (entity: BuildEntity, producerUid: string | undefined, { context }: Pick<Problem, 'context'>): Need[] => {
  const needs: Need[] = [];
  const pinned = producerUid === undefined ? undefined : { keys: [`u:${producerUid}`], count: 1 };
  if (toStepKind(entity) === 'queued' && entity.category !== 'merge') {
    needs.push(pinned ?? { keys: entity.producedBy.map((id) => `e:${id}`), count: 1 });
  }
  // A recruit goes after the first building of its tier (requiresOneOf).
  needs.push(...toRequirementGroups(entity, context.rules).map((ids) => ({ keys: ids.map((id) => `e:${id}`), count: 1 })));
  if (entity.category === 'research' || entity.category === 'transformation') {
    const location = getResearchLocation(entity, context.catalog, context.values.researchLocations);
    if (pinned) needs.push(pinned);
    else if (location !== undefined) needs.push({ keys: [`e:${location}`], count: 1 });
  }
  for (const { entityId, count } of entity.mergedFrom ?? []) {
    needs.push({ keys: [`e:${entityId}`], count: Math.ceil(count / (context.catalog.get(entityId)?.count ?? 1)) });
  }
  return needs;
};

// A merge keeps the supply of its inputs.
const toSupplyUse = (entity: BuildEntity) => (entity.category === 'merge' ? 0 : entity.supply);

const toProvidedSupply = (entity?: BuildEntity) => (entity && isBuildingCategory(entity) ? (entity.supplyProvided ?? 0) : 0);
