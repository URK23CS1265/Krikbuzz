// Fast rules that run on every message, with or without AI.
const LINK = /(https?:\/\/|www\.|t\.me|wa\.me|bit\.ly|\b[a-z0-9-]+\.(com|net|org|in|io|co|bet|win|xyz|app|link|club|live)\b)/i;
// "I bet Kumar hits a six" is fan talk; selling bets is not.
const BETTING = /\b(satta|matka|bookies?|bet(ting)? ?(app|site|id|tips?|group|link|account|online|here|now)s?|(place|put) (your |a |some )?(bets?|money)|(live|best|good) odds|tips? ?group|sure ?shot (tips?|win)|join (my|our)( \w+)? (group|channel)|whats ?app (me|group)|telegram)\b/i;
const PHONE = /(?:\+?\d[\s-]?){10,}/;
const ABUSE = /\b(f+u+c+k+\w*|bitch\w*|bastard\w*|asshole\w*|cunt\w*|whore\w*|slut\w*|nigg\w+|faggot\w*|retard\w*|chutiya\w*|madarchod\w*|bhenchod\w*|thevidiya\w*|thevdiya\w*|punda\w*|pundai\w*|otha\b|ommala\w*|koothi\w*|baadu)\b/i;
const TAMIL = /(தேவிடியா|புண்ட|ஓத்தா|கூதி|ஒம்மால)/;
// Threats at a person. "Bumrah killed him" is cricket and must pass.
const THREAT = /\b(i('| wi)?ll|gonna|going to|should)\s+(kill|murder|stab|rape|burn)\s+(you|u|your|ur)\b|\b(kill|hang) yourself\b|\bkys\b/i;

// A name shows in chat and on the leaderboard, so it can't be blank to the eye, reorder text or pose as the app.
const HIDDEN = /[\p{Cc}\u200B\u2060\uFEFF\u200E\u200F\u202A-\u202E\u2066-\u2069]/u;
const RESERVED = /\b(admin|moderator|official|commentary|krikbuzz)\b/i;
export const allowedName = (name: string) => /[\p{L}\p{N}]/u.test(name) && !HIDDEN.test(name) && !RESERVED.test(name) && !rules(name);

export function rules(text: string): string | undefined {
  // f.u.c.k and f u c k read as one word
  const joined = text.replace(/\b(\w)[\s.*_-]+(?=\w\b)/g, "$1");
  if (LINK.test(text) || PHONE.test(text) || BETTING.test(text)) return "Links, phone numbers and betting talk aren't allowed here.";
  if (ABUSE.test(text) || ABUSE.test(joined) || TAMIL.test(text) || THREAT.test(text)) return "That message is abusive, so it wasn't sent.";
  return undefined;
}
