// SAMPLE DATA for the screens around the live match. Every team, ground and creator is made up.
import type { TeamCode } from "./match.ts";

export const LEAGUE = "Vaigai T20 League";
export const MATCH_LINE = "Match 12, T20, Vaigai Ground";
export const TOSS = "Melur Kings won the toss and chose to bat";

export const sides6: Record<string, { name: string; colour: string }> = {
  VAI: { name: "Vaigai Strikers", colour: "#0b6e99" },
  MEL: { name: "Melur Kings", colour: "#8e2c6b" },
  THE: { name: "Theni Titans", colour: "#127a46" },
  DIN: { name: "Dindigul Dragons", colour: "#5b3fb0" },
  RAM: { name: "Ramnad Rhinos", colour: "#5d6b73" },
  SIV: { name: "Sivakasi Kings", colour: "#b45309" },
};

/** `day` counts from today, so the sample schedule never goes stale. Times are IST. */
export const fixtures = [
  { id: 13, day: 1, time: "19:00", home: "VAI", away: "THE", ground: "Vaigai Ground, Madurai" },
  { id: 14, day: 2, time: "15:30", home: "MEL", away: "DIN", ground: "Melur College Ground" },
  { id: 15, day: 2, time: "19:00", home: "RAM", away: "SIV", ground: "Coast Stadium, Ramnad" },
  { id: 16, day: 3, time: "19:00", home: "VAI", away: "DIN", ground: "Vaigai Ground, Madurai" },
  { id: 17, day: 4, time: "15:30", home: "THE", away: "MEL", ground: "Theni Town Ground" },
  { id: 18, day: 5, time: "19:00", home: "SIV", away: "VAI", ground: "Sivakasi Sports Park" },
];

/** Before tonight's match. Points are two for a win. */
export const table = [
  { team: "VAI", p: 5, w: 4, l: 1, nrr: "+0.84" },
  { team: "MEL", p: 5, w: 4, l: 1, nrr: "+0.39" },
  { team: "THE", p: 5, w: 3, l: 2, nrr: "+0.12" },
  { team: "DIN", p: 5, w: 2, l: 3, nrr: "-0.06" },
  { team: "RAM", p: 5, w: 1, l: 4, nrr: "-0.27" },
  { team: "SIV", p: 5, w: 1, l: 4, nrr: "-0.98" },
];

export const LANGUAGES = ["Tamil", "Telugu", "Hindi", "English"] as const;
export const creators: { id: string; name: string; lang: (typeof LANGUAGES)[number]; backs?: TeamCode; about: string }[] = [
  { id: "sara", name: "Saravanan R", lang: "Tamil", backs: "VAI", about: "Reacts over by over" },
  { id: "anitha", name: "Anitha K", lang: "Telugu", backs: "MEL", about: "Match analysis" },
  { id: "prasath", name: "Arun Prasath", lang: "Hindi", about: "Quick highlights" },
  { id: "meena", name: "Meena S", lang: "Tamil", about: "Explains the game to new fans" },
  { id: "joel", name: "Joel D", lang: "English", about: "Numbers and tactics" },
];
