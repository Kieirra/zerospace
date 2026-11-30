import { useCallback, useState } from 'react';
import { readPriorities, savePriorities } from '../../../build-editor/build-editor.storage.ts';
import type { PriorityId } from '../../optimizer.priorities.ts';

// Priorities of Optimize and Rework (US-010, lot 8), kept by the browser.
export const usePriorities = () => {
  const [priorities, setPriorities] = useState(readPriorities);
  const change = useCallback((next: readonly PriorityId[]) => {
    setPriorities(next);
    savePriorities(next);
  }, []);
  return { priorities, change };
};
