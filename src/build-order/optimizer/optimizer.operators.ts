import { MAX_ADDED_PRODUCERS, MAX_SHIFT } from './optimizer.constants.ts';
import { ADDED_KEY_PREFIX, isAddedProducer, isRemovedGene } from './optimizer.genome.ts';
import type { Problem } from './optimizer.problem.ts';
import type { Random } from './optimizer.random.ts';
import type { AddedGene, FreeGene, Gene } from './optimizer.types.ts';

type Operator = (genome: Gene[], problem: Problem, random: Random) => Gene[];

// One mutation drawn among the ones that can apply (US-010): only the free genes move, an anchor never does, and a gene
// of the original build is never removed but a duplicate producer building with Rework.
export const mutate: Operator = (genome, problem, random) => {
  const operators = toOperators(genome, problem);
  return operators.length === 0 ? genome : random.pick(operators)(genome, problem, random);
};

// The anchors of both parents are the same, in the same order. Each free gene of the original build takes its place
// among them from one parent or the other; the added genes keep theirs in the first parent.
export const crossover = (first: Gene[], second: Gene[], random: Random) => {
  const secondPlaces = new Map(
    toFreePlaces(second).flatMap((place): [string, FreePlace][] => (place.gene.kind === 'free' ? [[place.gene.uid, place]] : [])),
  );
  const places = toFreePlaces(first).map((place) =>
    place.gene.kind === 'free' && random.next() < 0.5 ? (secondPlaces.get(place.gene.uid) ?? place) : place,
  );
  const placesAfter = (anchorCount: number) =>
    places.filter((place) => place.anchorCount === anchorCount).sort((a, b) => a.index - b.index).map(({ gene }) => gene);
  const anchors = first.filter((gene) => gene.kind === 'anchor');
  return [...placesAfter(0), ...anchors.flatMap((anchor, index): Gene[] => [anchor, ...placesAfter(index + 1)])];
};

// Two free genes trade places.
export const swap: Operator = (genome, _problem, random) => {
  const free = toFreeIndexes(genome);
  const first = random.pick(free);
  const second = random.pick(free);
  const swapped = [...genome];
  [swapped[first], swapped[second]] = [swapped[second], swapped[first]];
  return swapped;
};

// Moves one free gene 1 to MAX_SHIFT places earlier or later, past anchors and free genes alike.
export const shift: Operator = (genome, _problem, random) => {
  const from = random.pick(toFreeIndexes(genome));
  const distance = 1 + random.int(MAX_SHIFT);
  const to = Math.min(genome.length - 1, Math.max(0, from + (random.next() < 0.5 ? -distance : distance)));
  return genome.toSpliced(from, 1).toSpliced(to, 0, genome[from]);
};

export const addHarvester: Operator = (genome, problem, random) =>
  problem.additions.harvester ? insertAt(genome, { kind: 'added', entityId: problem.additions.harvester.entityId }, random) : genome;

export const addSupply: Operator = (genome, problem, random) =>
  problem.additions.supplyId ? insertAt(genome, { kind: 'added', entityId: problem.additions.supplyId }, random) : genome;

// A unit on a producer of the build: the one it makes most, else one it can make.
export const addUnit: Operator = (genome, problem, random) => {
  if (problem.additions.producers.length === 0) return genome;
  const { uid, unitIds } = random.pick(problem.additions.producers);
  return insertAt(genome, { kind: 'added', entityId: random.pick(unitIds), producerUid: uid }, random);
};

// Rework (lot 9): a copy of a producer building of the build, then the units that type makes in the build after it, a
// loop or a queue, within the limits left.
export const addProducer: Operator = (genome, problem, random) => {
  const { entityId, units } = random.pick(problem.additions.producerCopies);
  const unit = random.pick(units);
  const key = toNextKey(genome);
  const count = unit.isLoop ? 1 : Math.min(unit.count, toRoom(genome, problem) - 1);
  const gene: AddedGene = { kind: 'added', entityId: unit.entityId, producerUid: key, ...(unit.isLoop && { repeat: true }) };
  let next = insertAt(genome, { kind: 'added', entityId, key }, random);
  for (let index = 0; index < count; index += 1) {
    const after = next.findIndex((other) => other.kind === 'added' && other.key === key) + 1;
    next = next.toSpliced(after + random.int(next.length - after + 1), 0, gene);
  }
  return next;
};

// An added producer building leaves with its units.
export const removeProducer: Operator = (genome, _problem, random) => {
  const keys = genome.filter(isAddedProducer).map(({ key }) => key);
  if (keys.length === 0) return genome;
  const key = random.pick(keys);
  return genome.filter((gene) => gene.kind !== 'added' || (gene.key !== key && gene.producerUid !== key));
};

export const removeAdded: Operator = (genome, _problem, random) => {
  const added = genome.flatMap((gene, index) => (gene.kind === 'added' ? [index] : []));
  return added.length === 0 ? genome : genome.toSpliced(random.pick(added), 1);
};

// Rework: a duplicate producer building leaves the build, or a removed one comes back.
export const toggleRemoval: Operator = (genome, problem, random) => {
  const indexes = toRemovalIndexes(genome, problem);
  if (indexes.length === 0) return genome;
  const index = random.pick(indexes);
  const gene = genome[index];
  if (gene.kind !== 'free') return genome;
  return genome.with(index, isRemovedGene(gene) ? { kind: 'free', uid: gene.uid } : { ...gene, isRemoved: true });
};

// The removable genes a toggle may flip: any removed one, a kept one while another step of its entity stays or when its
// entity may leave whole (lot 8).
export const toRemovalIndexes = (genome: Gene[], problem: Pick<Problem, 'removableUids' | 'keptEntityIds' | 'steps'>) => {
  if (problem.removableUids.size === 0) return [];
  const entityOf = (uid: string) => problem.steps.get(uid)?.step.entityId;
  const kept = new Map<string | undefined, number>();
  for (const gene of genome) {
    if (gene.kind !== 'added' && !isRemovedGene(gene)) kept.set(entityOf(gene.uid), (kept.get(entityOf(gene.uid)) ?? 0) + 1);
  }
  return genome.flatMap((gene, index) =>
    gene.kind === 'free' &&
    problem.removableUids.has(gene.uid) &&
    (isRemovedGene(gene) || !problem.keptEntityIds.has(entityOf(gene.uid) ?? '') || (kept.get(entityOf(gene.uid)) ?? 0) > 1)
      ? [index]
      : [],
  );
};

const toOperators = (genome: Gene[], problem: Problem) => {
  const { harvester, supplyId, producers, producerCopies, maxCount, maxUnitCount } = problem.additions;
  const added = genome.filter((gene) => gene.kind === 'added');
  const canAdd = added.length < maxCount;
  const units = countAddedUnits(genome, problem);
  const harvesters = added.filter(({ entityId }) => entityId === harvester?.entityId).length;
  const producerCount = genome.filter(isAddedProducer).length;
  const freeCount = toFreeIndexes(genome).length;
  const canAddProducer = producerCopies.length > 0 && producerCount < MAX_ADDED_PRODUCERS && toRoom(genome, problem) >= 2;
  return [
    ...(freeCount >= 2 ? [swap] : []),
    ...(freeCount >= 1 && genome.length >= 2 ? [shift] : []),
    ...(canAdd && harvester && harvesters < harvester.room ? [addHarvester] : []),
    ...(canAdd && units < maxUnitCount && producers.length > 0 ? [addUnit] : []),
    ...(canAdd && supplyId ? [addSupply] : []),
    ...(canAddProducer ? [addProducer] : []),
    ...(producerCount > 0 ? [removeProducer] : []),
    ...(added.length > 0 ? [removeAdded] : []),
    ...(toRemovalIndexes(genome, problem).length > 0 ? [toggleRemoval] : []),
  ];
};

// Added units: neither a harvester, a supply building nor an added producer building.
export const countAddedUnits = (genome: Gene[], { additions }: Pick<Problem, 'additions'>) =>
  genome.filter(
    (gene) =>
      gene.kind === 'added' && !isAddedProducer(gene) && gene.entityId !== additions.harvester?.entityId && gene.entityId !== additions.supplyId,
  ).length;

// Added steps left for a producer building and its units: one for the building, the others under the cap of the units.
const toRoom = (genome: Gene[], problem: Problem) =>
  Math.min(
    problem.additions.maxCount - genome.filter(({ kind }) => kind === 'added').length,
    problem.additions.maxUnitCount - countAddedUnits(genome, problem) + 1,
  );

// '+1', '+2'…: never a uid of the build.
const toNextKey = (genome: Gene[]) =>
  `${ADDED_KEY_PREFIX}${Math.max(0, ...genome.filter(isAddedProducer).map(({ key }) => Number(key.slice(ADDED_KEY_PREFIX.length)))) + 1}`;

const insertAt = (genome: Gene[], gene: Gene, random: Random) => genome.toSpliced(random.int(genome.length + 1), 0, gene);

// A removed gene is out of the build: moving it would change nothing.
const toFreeIndexes = (genome: Gene[]) => genome.flatMap((gene, index) => (gene.kind === 'anchor' || isRemovedGene(gene) ? [] : [index]));

// A free gene, its index and the number of anchors before it.
interface FreePlace {
  gene: FreeGene;
  index: number;
  anchorCount: number;
}

const toFreePlaces = (genome: Gene[]) => {
  let anchorCount = 0;
  return genome.flatMap((gene, index): FreePlace[] => {
    if (gene.kind === 'anchor') {
      anchorCount += 1;
      return [];
    }
    return [{ gene, index, anchorCount }];
  });
};
