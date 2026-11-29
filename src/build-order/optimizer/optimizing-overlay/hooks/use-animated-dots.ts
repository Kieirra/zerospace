import { useEffect, useState } from 'react';
import { DOTS_CYCLE_MS } from '../../optimizer.constants.ts';

const MAX_DOTS = 3;

// 1 to 3 dots over DOTS_CYCLE_MS; the ellipsis alone when the system asks for reduced motion.
export const useAnimatedDots = () => {
  const [isReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [count, setCount] = useState(MAX_DOTS);
  useEffect(() => {
    if (isReduced) return;
    const timer = setInterval(() => setCount((current) => (current % MAX_DOTS) + 1), DOTS_CYCLE_MS / MAX_DOTS);
    return () => clearInterval(timer);
  }, [isReduced]);
  return isReduced ? '…' : '.'.repeat(count);
};
