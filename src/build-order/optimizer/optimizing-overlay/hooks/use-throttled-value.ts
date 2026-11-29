import { useEffect, useRef, useState } from 'react';

// The latest value, given at most once per `intervalMs`: a live region is not flooded.
export const useThrottledValue = <T>(value: T, intervalMs: number) => {
  const [shown, setShown] = useState(value);
  const lastAt = useRef(0);
  useEffect(() => {
    const timer = setTimeout(
      () => {
        lastAt.current = Date.now();
        setShown(value);
      },
      Math.max(0, lastAt.current + intervalMs - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [value, intervalMs]);
  return shown;
};
