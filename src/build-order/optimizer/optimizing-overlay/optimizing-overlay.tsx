import clsx from 'clsx';
import { useEffect, useEffectEvent, useRef } from 'react';
import { ANNOUNCE_MS, OPTIMIZER_TEXTS } from '../optimizer.constants.ts';
import { useAnimatedDots } from './hooks/use-animated-dots.ts';
import { useThrottledValue } from './hooks/use-throttled-value.ts';

interface OptimizingOverlayProps {
  // 'Optimizing… {percent} %' or 'Reworking… {percent} %'.
  text: string;
  percent: number;
  onStop: () => void;
}

// Over the timeline while Optimize or Rework searches (US-010): blurred, the percent and Stop, focused at once; Escape stops too.
export const OptimizingOverlay = ({ text, percent, onStop }: OptimizingOverlayProps) => {
  const [label, percentText] = text.split('…');
  const stopRef = useRef<HTMLButtonElement>(null);
  const dots = useAnimatedDots();
  const announced = useThrottledValue(percent, ANNOUNCE_MS);
  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    onStop();
  });

  useEffect(() => {
    stopRef.current?.focus();
    const listener = (event: KeyboardEvent) => handleKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <div
      className={clsx(
        'absolute inset-0 z-10 flex flex-col items-center justify-center gap-3',
        'bg-panel/60 backdrop-blur-sm',
        'transition-opacity duration-150 starting:opacity-0 motion-reduce:transition-none',
      )}
    >
      <p aria-hidden="true" className="text-sm tabular-nums">
        {label}
        <span className="inline-block w-[1.2em] text-left">{dots}</span>
        {percentText.replace('{percent}', String(percent))}
      </p>
      <p role="status" aria-live="polite" className="sr-only">
        {text.replace('{percent}', String(announced))}
      </p>
      <button
        ref={stopRef}
        type="button"
        onClick={onStop}
        className="cursor-pointer border border-line bg-surface px-3 py-1.5 text-sm hover:bg-surface-hover"
      >
        {OPTIMIZER_TEXTS.stop}
      </button>
    </div>
  );
};
