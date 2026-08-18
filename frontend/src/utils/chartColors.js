// Exact hexes from the dataviz skill's documented palette (references/palette.md),
// validated with scripts/validate_palette.js. Snap to these — never eyeball a new
// value. Kept as plain JS (not CSS custom properties) because these are read
// directly by Recharts/SVG fills, where var() resolution is an extra risk we
// don't need to take on for a fixed, documented set of colors.

export const CATEGORICAL = [
  '#2a78d6', // 1 blue
  '#eb6834', // 2 orange
  '#1baf7a', // 3 aqua
  '#eda100', // 4 yellow
  '#e87ba4', // 5 magenta
  '#008300', // 6 green
  '#4a3aa7', // 7 violet
  '#e34948', // 8 red
];

// One hue, light -> dark. Used for sequential magnitude and ordinal tiers
// (e.g. ABC bands). Ordinal light end must stay >= step 250.
export const SEQUENTIAL = {
  100: '#cde2fb',
  150: '#b7d3f6',
  200: '#9ec5f4',
  250: '#86b6ef',
  300: '#6da7ec',
  350: '#5598e7',
  400: '#3987e5',
  450: '#2a78d6',
  500: '#256abf',
  550: '#1c5cab',
  600: '#184f95',
  650: '#104281',
  700: '#0d366b',
};

export const STATUS = {
  good: '#0ca30c',
  warning: '#fab219',
  serious: '#ec835a',
  critical: '#d03b3b',
};

export const CHROME = {
  surface: '#ffffff',
  hairline: '#e1e0d9',
  axis: '#c3c2b7',
  textMuted: '#898781',
  textSecondary: '#52514e',
  ink: '#0b0b0b',
};
