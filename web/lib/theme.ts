// Single source for colour: feeds OpenUI's theme and the CSS variables on <html>.
export const color = {
  ink: "#14213d", // scoreboard surface, primary text
  page: "#eef1f6",
  card: "#ffffff",
  quiet: "#4a5773",
  line: "#d5dbe6",
  // Good to bad, always from the batting side. Used as solid labels with words on them.
  marigold: "#f2b705", // SIX, the best ball there is; also "close" on the board
  good: "#15803d", // FOUR, winning, connected
  goodSoft: "#d3f0dc", // ones, twos and threes
  wicket: "#c81e1e", // OUT, losing, offline
} as const;

export const cssVars = Object.fromEntries(Object.entries(color).map(([k, v]) => [`--${k}`, v]));
