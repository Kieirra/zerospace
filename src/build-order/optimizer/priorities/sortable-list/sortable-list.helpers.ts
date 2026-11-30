// Alt+↑ / Alt+↓ on a row of a list of the priorities card (US-010, lot 8): one rank up or down; null for any other key.
export const toKeyStep = ({ key, altKey }: { key: string; altKey: boolean }) => {
  if (!altKey) return null;
  if (key === 'ArrowUp') return -1;
  return key === 'ArrowDown' ? 1 : null;
};

// Rank of a dragged row under the pointer: the other rows whose middle is above it. `rows`: the rows in their order,
// the dragged one at `from`.
export const toDropIndex = (pointerY: number, rows: Pick<DOMRect, 'top' | 'bottom'>[], from: number) =>
  rows.filter((row, index) => index !== from && (row.top + row.bottom) / 2 < pointerY).length;
