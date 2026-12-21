import { State, Tick } from "./meter";
import { isRed } from "../ui";
import { stateOf } from "./meter";
// The first check that turned the meter red, with the kind of red it was.
export function firstRed(ticks: Tick[]): { state: State; tick: Tick } | null {
  for (let k = 1; k <= ticks.length; k++) {
    const part = ticks.slice(0, k), s = stateOf(part);
    if (!isRed(s)) continue;
    const f = [...part].reverse().find((x) => x.said && (s === "detail" ? (x.details || []).some((d) => d.look === "confirmed") : s === "nosign" ? true : (x.score ?? 0) < 15 || x.contradiction));
    if (f) return { state: s, tick: f };
  }
  return null;
}
