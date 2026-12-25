// SAMPLE DATA. Fictional teams and players; nothing here is a real match.
import type { Ball, Extra } from "./cricket.ts";

export const home = { code: "VAI", name: "Vaigai Strikers", colour: "#0b6e99" };
export const away = { code: "MEL", name: "Melur Kings", colour: "#8e2c6b" };
export const target = 191; // Melur Kings made 190/6
export const votes = { home: 851, away: 397 };

export const battingOrder = [
  "Arun", "Karthik", "Selvam", "Prakash", "Dinesh", "Manikandan",
  "Ravi", "Suresh", "Kumar", "Vignesh", "Bala",
];
export const bowlerNames = ["Ashok", "Naveen", "Gopi", "Saravanan", "Imran"];

/** Both squads of the simulated match. The last five of each bowl. Every name is made up. */
export const teams = {
  VAI: { ...home, order: battingOrder, bowlers: battingOrder.slice(6) },
  MEL: { ...away, order: ["Hari", "Vimal", "Senthil", "Ramesh", "Ganesh", "Mohan", ...bowlerNames], bowlers: bowlerNames },
};
export type TeamCode = keyof typeof teams;

const overs = [
  "1 0 4 0 1 1", "0 6 1 0 4 0", "1 1 0 W 2 1", "4 4 0 1 0 1", "1 wd 0 2 6 0 1",
  "0 1 1 4 0 1", "1 1 W 0 1 2", "2 1 1 6 0 1", "1 0 1 1 4 1", "0 2 1 1 nb 4 1",
  "1 W 0 1 1 4", "6 1 0 2 1 1", "1 1 4 0 1 2", "0 1 lb1 6 1 0", "1 4 1 W 0 1",
  "2 1 0 4 0 1", "1 W 4 0 1 W", "1 2 W 1 wd 2 0",
];

export const balls: Ball[] = overs
  .flatMap((over, i) => over.split(" ").map((token) => ({ token, bowler: bowlerNames[i % 5] })))
  .map(({ token, bowler }, i) => {
    const base = { seq: i + 1, bowler };
    if (token === "W") return { ...base, runs: 0, wicket: "Caught" as const };
    const extra = token.match(/^(wd|nb|lb|b)(\d?)$/);
    if (extra) return { ...base, runs: Number(extra[2] || 1), extra: extra[1] as Extra };
    return { ...base, runs: Number(token) };
  });

/** Where this viewer stopped watching: end of over 16. */
export const lastSeenIndex = overs.slice(0, 16).join(" ").split(" ").length;
