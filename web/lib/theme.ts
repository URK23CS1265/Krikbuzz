// Single source for colour: feeds OpenUI's theme and the CSS variables on <html>.
export const color = {
  ink: "#0d1526", // dark surfaces, and text on light ones
  night: "#080d18", // behind everything
  text: "#131c38",
  quiet: "#586079",
  page: "#eef1f6",
  paper: "#fffdf8", // cards and pop-ups in the light design // light tiles, and the scorer's daylight page
  // Good to bad, always from the batting side. Used as solid labels with words on them.
  marigold: "#f2b705", // SIX, the best ball there is; also "close" on the board
  good: "#15803d", // FOUR, winning, connected
  goodSoft: "#d3f0dc", // ones, twos and threes
  wicket: "#c81e1e", // OUT, losing, offline
} as const;

export const cssVars = Object.fromEntries(Object.entries(color).map(([k, v]) => [`--${k}`, v]));
