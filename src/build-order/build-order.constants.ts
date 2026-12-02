export const KIND_COLORS = {
  hexite: '#27BBF0',
  flux: '#C856E6',
  supply: '#D6D4DD',
  building: '#AEB9CC',
  unit: '#4FD18B',
  research: '#8A9BFF',
  mercenary: '#FF9640',
  hero: '#FFD45C',
  click: '#ECEBFF',
  idle: '#FFB347',
  misc: '#5FD3C6',
  // Xol molten form (Mazar 2026-11-21): lava, apart from the flat orange of the mercenaries.
  molten: '#FF4A1C',
  // Production charge of a Xol producer (Mazar 2026-11-21): electric blue, apart from the mercenary slots and the lava.
  charge: '#7FD8FF',
} as const;

// Lava of the Xol molten forms (Mazar 2026-11-21), with KIND_COLORS.molten: its glow, the dark of the molten number and the
// text on it; pale, the Molten Core bars (Mazar 2026-12-02), as light as the other buildings.
export const LAVA_COLORS = { glow: '#FFC24A', dark: '#1A0500', text: '#FFD9C2', pale: '#E8AE94' } as const;

// Legion war machines and their turrets (Mazar 2026-12-02), in the colors of the blue turret icons of the data (Gatling
// Gun, Shield Generator, Pulseforge Accelerator…): deep blue #042E4D, mid blue #0863A7, ice blue #8ACEF8. `machine` fills
// the Terror Tank and the Dreadnought, built like buildings but units: building shape, ice blue, like the pale lava of the
// Molten Cores; `turret` and `turretEdge` the turret chips, filled with the mid blue; `dark` and `text` the turret button
// at rest; `full` the button of a full unit, steel, never a color of error.
export const TURRET_COLORS = {
  machine: '#8ACEF8',
  turret: '#0863A7',
  turretEdge: '#8ACEF8',
  turretText: '#F2FAFF',
  dark: '#042E4D',
  text: '#E3F5FE',
  full: '#7A7B8A',
} as const;

export const MAX_TITLE_LENGTH = 60;
export const MAX_AUTHOR_LENGTH = 30;

// The ★ of a prioritized step (US-010, lot 8): a bright yellow, readable on the dark background (Kieirra 2026-11-30).
export const PRIORITY_STAR_COLOR = '#facc15';
