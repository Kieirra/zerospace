import { KIND_COLORS, LAVA_COLORS } from '../../build-order.constants.ts';

interface MoltenNumberProps {
  numbers: number[];
}

// Molten order of a unit or of its molten form (Mazar 2026-11-21): a dark pill outlined in lava at the right end of the
// chip, « 1·2 » for a pack of 2 Rollers.
export const MoltenNumber = ({ numbers }: MoltenNumberProps) => (
  <span
    aria-label={`Molten ${numbers.join(', ')}`}
    className="ml-auto inline-flex shrink-0 items-center justify-center rounded-full px-[3px] text-[10px] leading-none font-bold tabular-nums"
    style={{
      minWidth: 14,
      height: 14,
      marginRight: 1,
      background: LAVA_COLORS.dark,
      border: `1.5px solid ${KIND_COLORS.molten}`,
      color: LAVA_COLORS.text,
    }}
  >
    {numbers.join('·')}
  </span>
);
