import { useRef, useState } from 'react';
import { useTimelineEditing } from '../timeline-editing.ts';
import { isTurretUnitFull } from '../../build-order.helpers.ts';
import { toButtonStyle, toTurretCount } from './turret-button.helpers.ts';
import { TurretMenu } from './turret-menu/turret-menu.tsx';
import type { BuildCatalog } from '../../build-order.types.ts';
import type { LaneTurrets } from '../timeline.types.ts';

interface TurretButtonProps {
  laneId: string;
  // 'Terror Tank #1'.
  laneLabel: string;
  turrets: LaneTurrets;
  catalog: BuildCatalog;
}

// Button of a Terror Tank or a Dreadnought in the right column (Mazar 2026-12-02): it tells the places taken; a click opens
// the turrets of that unit. Each click on one puts it on that unit as soon as possible; the list stays open to add several,
// its turrets greyed out once the unit is full. Escape, a press outside or a scroll closes it.
export const TurretButton = ({ laneId, laneLabel, turrets, catalog }: TurretButtonProps) => {
  const { onAddTurret } = useTimelineEditing();
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const count = toTurretCount(turrets);
  const isFull = isTurretUnitFull(turrets);
  if (!onAddTurret) return <span>turrets {count}</span>;
  return (
    <span className="inline-flex">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Turrets of ${laneLabel}: ${count}`}
        title={`Turrets of ${laneLabel}`}
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex cursor-pointer items-center gap-1 px-1.5 py-[3px] text-[11.5px] leading-none font-semibold tabular-nums transition-[filter,box-shadow] duration-100 hover:brightness-125"
        style={toButtonStyle(isFull, isOpen)}
      >
        <span aria-hidden="true" className="text-[13px] leading-none">
          {isFull ? '✓' : '+'}
        </span>
        {count}
        <span aria-hidden="true" className="text-[9px]">
          ▼
        </span>
      </button>
      {isOpen && (
        <TurretMenu
          buttonRef={buttonRef}
          laneLabel={laneLabel}
          turrets={turrets}
          catalog={catalog}
          onAdd={(turretId) => onAddTurret(laneId, turretId)}
          onClose={() => setIsOpen(false)}
        />
      )}
    </span>
  );
};
