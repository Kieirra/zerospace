import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';
import { fill } from '../../hooks/use-optimizer.helpers.ts';
import { OPTIMIZER_TEXTS } from '../../optimizer.constants.ts';
import { movePriority } from '../../optimizer.priorities.ts';
import { toDropIndex, toKeyStep } from './sortable-list.helpers.ts';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';

export interface SortableItem {
  id: string;
  name: string;
}

interface SortableListProps {
  items: readonly SortableItem[];
  // The ids in their new order.
  onChange: (ids: string[]) => void;
  // Shown instead of the rank of each row (the yellow ★ of the prioritized steps, Kieirra 2026-11-30).
  marker?: ReactNode;
}

// A list of the priorities card in its order (US-010, lot 8): the ★ of the build, or the categories. Each row is dragged
// by its handle (pointer events), or moved one rank with Alt+↑ / Alt+↓ once focused, keeping the focus; the new rank is
// announced politely.
export const SortableList = ({ items, onChange, marker }: SortableListProps) => {
  const rows = useRef(new Map<string, HTMLLIElement>());
  const focusAfterMove = useRef<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const ids = items.map(({ id }) => id);

  // A row moved in the DOM loses the focus.
  useLayoutEffect(() => {
    if (focusAfterMove.current === null) return;
    rows.current.get(focusAfterMove.current)?.focus();
    focusAfterMove.current = null;
  }, [items]);

  const announce = (id: string, order: readonly string[]) => {
    const name = items.find((item) => item.id === id)?.name ?? id;
    setAnnouncement(fill(OPTIMIZER_TEXTS.rankAnnounce, { name, rank: order.indexOf(id) + 1, count: order.length }));
  };
  const move = (from: number, to: number) => {
    const next = movePriority(ids, from, to);
    if (next !== ids) onChange([...next]);
    return next;
  };

  const moveByKey = (event: KeyboardEvent<HTMLLIElement>, id: string) => {
    const step = toKeyStep(event);
    if (step === null) return;
    event.preventDefault();
    const from = ids.indexOf(id);
    const next = move(from, from + step);
    if (next === ids) return;
    focusAfterMove.current = id;
    announce(id, next);
  };

  const startDrag = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggedId(id);
  };
  const drag = (event: PointerEvent<HTMLButtonElement>, id: string) => {
    if (draggedId !== id) return;
    const rects = ids.map((other) => rows.current.get(other)?.getBoundingClientRect() ?? { top: 0, bottom: 0 });
    const from = ids.indexOf(id);
    move(from, toDropIndex(event.clientY, rects, from));
  };
  const endDrag = (id: string) => {
    if (draggedId !== id) return;
    setDraggedId(null);
    announce(id, ids);
  };

  return (
    <>
      <ol className="flex flex-col">
        {items.map(({ id, name }, index) => (
          <li
            key={id}
            ref={(element) => {
              if (element) rows.current.set(id, element);
              return () => {
                rows.current.delete(id);
              };
            }}
            tabIndex={0}
            onKeyDown={(event) => moveByKey(event, id)}
            className={clsx('flex items-center gap-2 py-0.5 pr-2 text-text', draggedId === id && 'bg-surface-hover')}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label={fill(OPTIMIZER_TEXTS.moveHandle, { name })}
              onPointerDown={(event) => startDrag(event, id)}
              onPointerMove={(event) => drag(event, id)}
              onPointerUp={() => endDrag(id)}
              onPointerCancel={() => endDrag(id)}
              className={clsx('w-4 touch-none text-muted hover:text-text', draggedId === id ? 'cursor-grabbing' : 'cursor-grab')}
            >
              ⠿
            </button>
            <span className="w-3 text-right text-muted tabular-nums">{marker ?? index + 1}</span>
            {name}
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </>
  );
};
