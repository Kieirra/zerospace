// Priorities of Optimize and Rework (US-010, lot 8): the categories of the score, first one first. The ★ targets come
// before them all and are no category: they are the main criterion of the score.
export type PriorityId = 'high-tech' | 'heroes' | 'low-tech' | 'bases' | 'researches' | 'harvesters';

// The order of the weights of lot 3: with it, the weights stay the ones of lot 3 exactly.
export const DEFAULT_PRIORITIES: readonly PriorityId[] = ['high-tech', 'heroes', 'low-tech', 'bases', 'researches', 'harvesters'];

export const PRIORITY_NAMES: Record<PriorityId, string> = {
  'high-tech': 'High-tech units',
  heroes: 'Heroes',
  'low-tech': 'Low-tech units',
  bases: 'Bases',
  researches: 'Researches',
  harvesters: 'Harvesters',
};

export const isDefaultPriorities = (priorities: readonly PriorityId[]) =>
  priorities.length === DEFAULT_PRIORITIES.length && priorities.every((id, index) => id === DEFAULT_PRIORITIES[index]);

// Each category once, in any order; anything else is the default order.
export const toPriorities = (value: unknown): readonly PriorityId[] => {
  if (!Array.isArray(value) || value.length !== DEFAULT_PRIORITIES.length) return DEFAULT_PRIORITIES;
  const ids = new Set<unknown>(value);
  return DEFAULT_PRIORITIES.every((id) => ids.has(id)) ? (value as PriorityId[]) : DEFAULT_PRIORITIES;
};

// The item moved to `to` (a category, a ★ of the build), the others keeping their order; the same list when nothing
// moves.
export const movePriority = <T,>(priorities: readonly T[], from: number, to: number): readonly T[] => {
  const target = Math.max(0, Math.min(priorities.length - 1, to));
  if (from === target || from < 0 || from >= priorities.length) return priorities;
  return priorities.toSpliced(from, 1).toSpliced(target, 0, priorities[from]);
};
