// What counts as a wrong value: a number, time, date or lettered zone that was swapped for another one.
// Shared by the page and the server; eval/score_Q.py uses the same rules.
const WORDS = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const ORD = "zeroth first second third fourth fifth sixth seventh eighth ninth tenth".split(" ");
const NUM: Record<string, string> = Object.fromEntries([...WORDS.map((w, i) => [w, String(i)]), ...ORD.map((w, i) => [w, String(i)]), ["thirty", "30"], ["forty", "40"], ["fifty", "50"], ["sixty", "60"], ["seventy", "70"], ["eighty", "80"], ["ninety", "90"], ["noon", "12"], ["midnight", "12"]]);
const DAYS = "monday tuesday wednesday thursday friday saturday sunday january february march april june july august september october november december".split(" ");
export function values(text: string): Set<string> {
  // a number spelled digit by digit ("3-1-1") is one number
  const t = text.toLowerCase().replace(/\b\d(?:-\d){2,}\b/g, (m) => m.replace(/-/g, "")).replace(/([ap])\.?\s?m\b\.?/g, " $1m ").replace(/(\d):00\b/g, "$1").replace(/(\d),(\d{3})/g, "$1$2").replace(/(\d)(st|nd|rd|th)\b/g, "$1");
  const out = new Set<string>();
  for (const w of t.match(/[a-z0-9]+/g) || []) { const v = NUM[w] || w; if (/^\d+$/.test(v) || DAYS.includes(v) || v === "am" || v === "pm") out.add(v); }
  for (const m of t.matchAll(/\b(?:zones?|levels?|routes?|areas?|districts?|sections?)\s+([a-z])\b/g)) out.add("letter " + m[1]);
  return out;
}
const minus = (a: Set<string>, b: Set<string>) => [...a].filter((x) => !b.has(x));
/** The swapped values, or null when nothing was swapped (left out, added, reworded, or a name). */
export function swapped(said: string, signed: string): { said: string[]; signed: string[] } | null {
  const a = values(said), b = values(signed), x = minus(a, b), y = minus(b, a);
  return x.length && y.length ? { said: x, signed: y } : null;
}
/** If the official says the "wrong" value too, in the same stretch, the two lists were only lined up wrongly. */
export const saidToo = (speech: string, said: string, signed: string) => { const s = swapped(said, signed), v = values(speech); return !!s && s.signed.every((x) => v.has(x)); };
/** Does a second, separate reading of the same signing agree with the wrong value and not contain the official's? */
export function secondVerdict(reading: string, said: string, signed: string): "confirmed" | "cleared" | "unsure" {
  const s = swapped(said, signed); if (!s) return "cleared";
  const r = values(reading);
  if (s.said.some((v) => r.has(v))) return "cleared";
  return s.signed.every((v) => r.has(v)) ? "confirmed" : "unsure";
}
