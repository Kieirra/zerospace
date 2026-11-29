import { MAX_SHIFT } from './optimizer.constants.ts';
import type { Problem } from './optimizer.problem.ts';
import type { Random } from './optimizer.random.ts';
import type { FreeGene, Gene } from './optimizer.types.ts';

type Operator = (genome: Gene[], problem: Problem, random: Random) => Gene[];

// One mutation drawn among the ones that can apply (US-010): only the free genes move, an anchor never does, and a gene
// of the original build is never removed.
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

export const removeAdded: Operator = (genome, _problem, random) => {
  const added = genome.flatMap((gene, index) => (gene.kind === 'added' ? [index] : []));
  return added.length === 0 ? genome : genome.toSpliced(random.pick(added), 1);
};

const toOperators = (genome: Gene[], problem: Problem) => {
  const { harvester, supplyId, producers, maxCount } = problem.additions;
  const added = genome.filter((gene) => gene.kind === 'added');
  const canAdd = added.length < maxCount;
  const harvesters = added.filter(({ entityId }) => entityId === harvester?.entityId).length;
  const freeCount = toFreeIndexes(genome).length;
  return [
    ...(freeCount >= 2 ? [swap] : []),
    ...(freeCount >= 1 && genome.length >= 2 ? [shift] : []),
    ...(canAdd && harvester && harvesters < harvester.room ? [addHarvester] : []),
    ...(canAdd && producers.length > 0 ? [addUnit] : []),
    ...(canAdd && supplyId ? [addSupply] : []),
    ...(added.length > 0 ? [removeAdded] : []),
  ];
};

const insertAt = (genome: Gene[], gene: Gene, random: Random) => genome.toSpliced(random.int(genome.length + 1), 0, gene);

const toFreeIndexes = (genome: Gene[]) => genome.flatMap((gene, index) => (gene.kind === 'anchor' ? [] : [index]));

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
