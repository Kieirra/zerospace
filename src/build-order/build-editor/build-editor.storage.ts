import { DEFAULT_PRIORITIES, toPriorities } from '../optimizer/optimizer.priorities.ts';
import type { PriorityId } from '../optimizer/optimizer.priorities.ts';

// Preferences kept by the browser (`localStorage`): never needed, never throwing.

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

// Requires box of Add step (US-010): off by default.
export const AUTO_REQUIRES_KEY = 'theorycraft.autoRequires.v1';

export const readAutoRequires = (storage: StorageLike | null = getStorage()) => tryRun(() => storage?.getItem(AUTO_REQUIRES_KEY)) === 'true';

export const saveAutoRequires = (value: boolean, storage: StorageLike | null = getStorage()) => {
  tryRun(() => storage?.setItem(AUTO_REQUIRES_KEY, String(value)));
};

// Priorities of Optimize and Rework (US-010, lot 8): the default order when absent or not a list of each category once.
export const PRIORITIES_KEY = 'theorycraft.priorities.v1';

export const readPriorities = (storage: StorageLike | null = getStorage()): readonly PriorityId[] => {
  const raw = tryRun(() => storage?.getItem(PRIORITIES_KEY)) ?? null;
  return raw === null ? DEFAULT_PRIORITIES : toPriorities(tryRun(() => JSON.parse(raw)));
};

export const savePriorities = (priorities: readonly PriorityId[], storage: StorageLike | null = getStorage()) => {
  tryRun(() => storage?.setItem(PRIORITIES_KEY, JSON.stringify(priorities)));
};

// No storage on the server (Astro) nor where the browser refuses it.
export const getStorage = (): StorageLike | null => (typeof window === 'undefined' ? null : (tryRun(() => window.localStorage) ?? null));

export const tryRun = <T>(run: () => T): T | undefined => {
  try {
    return run();
  } catch {
    return undefined;
  }
};

export const parseObject = (raw: string | null): Record<string, unknown> => {
  const value: unknown = raw === null ? null : tryRun(() => JSON.parse(raw));
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
};
