import { ControlTooltip } from '../../control-tooltip/control-tooltip.tsx';
import { useControlTooltip } from '../../control-tooltip/hooks/use-control-tooltip.ts';
import { OPTIMIZER_TEXTS } from '../../optimizer/optimizer.constants.ts';

interface RequiresToggleProps {
  isChecked: boolean;
  onChange: (isChecked: boolean) => void;
}

// Add requirements box of Add step (US-010): a card click also adds the buildings and researches it is missing. Its
// tooltip, the one of Optimize, goes under the box: the header of Add step is at the top of the page.
export const RequiresToggle = ({ isChecked, onChange }: RequiresToggleProps) => {
  const controlTooltip = useControlTooltip();
  return (
    <>
      <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted" {...controlTooltip.triggerProps}>
        <input
          type="checkbox"
          checked={isChecked}
          aria-describedby={controlTooltip.anchor ? controlTooltip.id : undefined}
          onChange={(event) => onChange(event.target.checked)}
          className="m-0 size-3 cursor-pointer"
        />
        {/* Trimmed to its capitals, so the box centres on them and they sit on the baseline of the title. */}
        <span className="[text-box:trim-both_cap_alphabetic]">{OPTIMIZER_TEXTS.requires}</span>
      </label>
      {controlTooltip.anchor && (
        <ControlTooltip
          id={controlTooltip.id}
          name={OPTIMIZER_TEXTS.requires}
          description={OPTIMIZER_TEXTS.requiresTooltip}
          reason={null}
          anchor={controlTooltip.anchor}
        />
      )}
    </>
  );
};
