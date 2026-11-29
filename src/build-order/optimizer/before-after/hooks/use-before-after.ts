import { useCallback, useState } from 'react';
import type { Build } from '../../../build-order.types.ts';
import type { BeforeAfter } from '../before-after.helpers.ts';

export interface ShownBeforeAfter {
  id: number;
  comparison: BeforeAfter;
  // Build right after the run applied; null until the render that follows it.
  build: Build | null;
}

// The comparison of the last run that changed the build (US-010, lot 7), dropped by any later change of the build (edit,
// undo, redo), like the Undo toast.
export const useBeforeAfter = (build: Build) => {
  const [shown, setShown] = useState<ShownBeforeAfter | null>(null);
  if (shown !== null && shown.build === null) {
    setShown({ ...shown, build });
  } else if (shown?.build && shown.build !== build) {
    setShown(null);
  }
  const show = useCallback(
    (comparison: BeforeAfter) => setShown((current) => ({ id: (current?.id ?? 0) + 1, comparison, build: null })),
    [],
  );
  const hide = useCallback(() => setShown(null), []);
  return { shown, show, hide };
};
