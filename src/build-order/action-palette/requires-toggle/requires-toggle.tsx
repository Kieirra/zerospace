import { OPTIMIZER_TEXTS } from '../../optimizer/optimizer.constants.ts';

interface RequiresToggleProps {
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
}

// Add requirements box of Add step (US-010): a card click also adds the buildings and researches it is missing.
export const RequiresToggle = ({ isChecked, onChange }: RequiresToggleProps) => (
  <label title={OPTIMIZER_TEXTS.requiresTooltip} className="flex cursor-pointer items-center gap-1.5 text-xs text-muted">
    <input
      type="checkbox"
      checked={isChecked}
      onChange={(event) => onChange(event.target.checked)}
      className="m-0 size-3 cursor-pointer"
    />
    {/* Trimmed to its capitals, so the box centres on them and they sit on the baseline of the title. */}
    <span className="[text-box:trim-both_cap_alphabetic]">{OPTIMIZER_TEXTS.requires}</span>
  </label>
);
