import clsx from 'clsx';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EntityIcon } from '../../../entity-icon/entity-icon.tsx';
import { toMenuPosition } from '../../step-menu/step-menu.helpers.ts';
import { useMenuDismiss } from '../../step-menu/hooks/use-menu-dismiss.ts';
import { isTurretUnitFull } from '../../../build-order.helpers.ts';
import { toTurretChoices, toTurretCount } from '../turret-button.helpers.ts';
import type { RefObject } from 'react';
import type { BuildCatalog } from '../../../build-order.types.ts';
import type { LaneTurrets } from '../../timeline.types.ts';

interface TurretMenuProps {
  buttonRef: RefObject<HTMLButtonElement | null>;
  laneLabel: string;
  turrets: LaneTurrets;
  catalog: BuildCatalog;
  onAdd: (turretId: string) => void;
  onClose: () => void;
}

const MENU_GAP_PX = 4;

// The turrets of a Terror Tank or a Dreadnought, under its button, or beside it when the window lacks room. In the page
// body: the sticky right column of the lanes below would cover it. Placed again when a turret added makes the lane taller;
// a press on the button itself is not outside.
export const TurretMenu = ({ buttonRef, laneLabel, turrets, catalog, onAdd, onClose }: TurretMenuProps) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const isFull = isTurretUnitFull(turrets);
  useMenuDismiss(
    menuRef,
    {
      onEscape: () => {
        onClose();
        buttonRef.current?.focus({ preventScroll: true });
      },
      onDismiss: onClose,
    },
    buttonRef,
  );
  useLayoutEffect(() => {
    const button = buttonRef.current?.getBoundingClientRect();
    const menu = menuRef.current?.getBoundingClientRect();
    if (!button || !menu) return;
    const pointer = { x: button.right - menu.width, y: button.bottom + MENU_GAP_PX };
    setPosition(toMenuPosition(pointer, menu, { width: window.innerWidth, height: window.innerHeight }));
  }, [buttonRef, turrets.count]);

  return createPortal(
    <div
      ref={menuRef}
      role="menu"
      aria-label={`Turrets of ${laneLabel}`}
      className="fixed z-[65] min-w-52 border border-line bg-panel py-1 text-left text-[12px] whitespace-nowrap text-text shadow-lg shadow-black/60"
      style={{ ...(position ?? { left: 0, top: 0 }), visibility: position ? undefined : 'hidden' }}
    >
      <div className="flex items-center justify-between gap-4 px-3 pt-1 pb-1.5 text-[11px] text-muted">
        <span>{laneLabel}</span>
        <span className={clsx('tabular-nums', isFull && 'text-text')}>{toTurretCount(turrets)}</span>
      </div>
      {toTurretChoices(catalog, turrets.unitId).map((turret) => (
        <button
          key={turret.id}
          type="button"
          role="menuitem"
          disabled={isFull}
          title={isFull ? `${laneLabel} is full (${turrets.max}/${turrets.max}).` : undefined}
          onClick={() => onAdd(turret.id)}
          className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-1 outline-none enabled:hover:bg-surface-hover enabled:focus:bg-surface-hover disabled:cursor-default disabled:opacity-40"
        >
          <EntityIcon entity={turret} />
          <span>{turret.displayName}</span>
        </button>
      ))}
    </div>,
    document.body,
  );
};
