import { useEffect, useId, useState } from 'react';
import type { FocusEvent, MouseEvent } from 'react';

// Where the tooltip of a control shows (US-010): at once on hover and keyboard focus, gone on leave, blur and Escape.
// The handlers go on an element around the control, its rectangle the anchor.
export const useControlTooltip = () => {
  const id = useId();
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const isShown = anchor !== null;

  // On the document, never stopped: the shortcuts of the editor keep Escape.
  useEffect(() => {
    if (!isShown) return;
    const hideOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAnchor(null);
    };
    document.addEventListener('keydown', hideOnEscape);
    return () => document.removeEventListener('keydown', hideOnEscape);
  }, [isShown]);

  const hide = () => setAnchor(null);

  return {
    id,
    anchor,
    triggerProps: {
      onMouseEnter: (event: MouseEvent<HTMLElement>) => setAnchor(event.currentTarget.getBoundingClientRect()),
      onMouseLeave: hide,
      // Keyboard focus only: the focus given back after a search started by a click shows nothing.
      onFocus: (event: FocusEvent<HTMLElement>) => {
        if (event.target.matches(':focus-visible')) setAnchor(event.currentTarget.getBoundingClientRect());
      },
      onBlur: hide,
    },
  };
};
