import { PRIORITY_STAR_COLOR } from '../build-order.constants.ts';

interface StarTextProps {
  text: string;
}

// A text of the menus and of the priorities card (US-010, lot 8): its ★ in yellow, the rest unchanged.
export const StarText = ({ text }: StarTextProps) =>
  text.split('★').flatMap((part, index) =>
    index === 0
      ? [part]
      : [
          <span key={index} style={{ color: PRIORITY_STAR_COLOR }}>
            ★
          </span>,
          part,
        ],
  );
