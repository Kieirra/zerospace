import clsx from 'clsx';
import { KIND_COLORS, LAVA_COLORS } from '../../build-order.constants.ts';
import { useTimelineEditing } from '../timeline-editing.ts';

// Molten button at the end of the legend row (Mazar 2026-12-02), in the colors of the molten marks: at rest a lava outline
// on the dark of the molten number, like « Molten order »; pressed, filled with lava like a molten form, and the pointer
// turns lava. Greyed out without a Molten Core in the build.
export const MoltenLinkButton = () => {
  const control = useTimelineEditing().moltenLink;
  if (!control) return null;
  const { isActive, isDisabled, onToggle } = control;
  return (
    <button
      type="button"
      disabled={isDisabled}
      aria-pressed={isActive}
      title={isDisabled ? 'Add a Molten Core first' : isActive ? 'Click a unit, then a Molten Core (Esc to cancel)' : 'Link a unit to a Molten Core'}
      onClick={onToggle}
      className={clsx(
        'ml-auto shrink-0 cursor-pointer border px-3 py-1 text-xs font-semibold tracking-[.12em] uppercase transition-[filter,box-shadow] duration-100',
        'enabled:hover:brightness-125 disabled:cursor-default disabled:opacity-40',
      )}
      style={isActive ? ACTIVE_STYLE : REST_STYLE}
    >
      Molten
    </button>
  );
};

const REST_STYLE = {
  borderColor: `color-mix(in srgb, ${KIND_COLORS.molten} 70%, transparent)`,
  background: LAVA_COLORS.dark,
  color: LAVA_COLORS.text,
};

const ACTIVE_STYLE = {
  borderColor: '#FFD98A',
  background: `linear-gradient(180deg, ${LAVA_COLORS.glow} 0%, #FF7A1A 45%, ${KIND_COLORS.molten} 100%)`,
  color: LAVA_COLORS.dark,
  boxShadow: `0 0 8px 1px color-mix(in srgb, ${KIND_COLORS.molten} 80%, transparent)`,
};
