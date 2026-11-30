import { useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

// Page coordinates of the bottom right corner of a control while a card under it is open (US-010): measured at the
// opening and on resize, so the card follows the page scroll. The Before / After card and the priorities of Rework.
export const usePageAnchor = (anchorRef: RefObject<HTMLElement | null>, isOpen: boolean) => {
  const [anchor, setAnchor] = useState<Pick<DOMRect, 'right' | 'bottom'> | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const measure = () => {
      const rect = anchorRef.current?.getBoundingClientRect();
      if (rect) setAnchor({ right: rect.right + window.scrollX, bottom: rect.bottom + window.scrollY });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [isOpen, anchorRef]);

  return anchor;
};
