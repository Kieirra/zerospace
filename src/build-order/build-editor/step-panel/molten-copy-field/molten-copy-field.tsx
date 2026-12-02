interface MoltenCopyFieldProps {
  isMolten: boolean;
  onChange: (isMolten: boolean) => void;
}

// 'Copy a Molten unit' of a Replicate copy (Mazar 2026-12-02): it waits for a molten unit of its target and pays
// twice the energy; unchecked, a unit not molten goes first, the cheaper.
export const MoltenCopyField = ({ isMolten, onChange }: MoltenCopyFieldProps) => (
  <label className="flex cursor-pointer items-center gap-2 pl-[72px]">
    <input type="checkbox" checked={isMolten} onChange={(event) => onChange(event.target.checked)} className="cursor-pointer accent-accent" />
    Copy a Molten unit
  </label>
);
