// The meter: compares what was said with what the signing conveys, window by window.
// The rule below is the one calibrated in the stage-3 test (spikes/baseline-test.md):
// 10 s windows; speech for a window = lines overlapping [start - 6 s, end + 1 s];
// alarm when the mean of the last 3 window scores is below ALARM_BELOW.
export type Line = { start: number; end: number; text: string };
export type Signed = { start: number; end: number; text: string; final: boolean; seen?: number };
export type Tick = { t: number; at?: number; a: number; b: number; score: number | null; reason: string; said: string; signed: string };
export type State = "idle" | "listening" | "ok" | "unclear" | "alarm" | "nosign";

export const RULE = {
  window: 10,           // seconds per window
  saidBefore: 6,        // speech window starts this much earlier (interpreters lag)
  saidAfter: 1,
  settle: 5,            // wait this long after a window ends before scoring it (late locks)
  rolling: 3,
  alarmBelow: 8.34,     // calibrated: mean of 3 windows below this = not conveying
  okAt: 25,             // mean of 3 windows at or above this = conveying
  warnBelow: 15,        // one window below this = amber "check"
};

export function saidIn(lines: Line[], a: number, b: number) {
  return lines.filter((l) => l.end > a - RULE.saidBefore && l.start < b + RULE.saidAfter).map((l) => l.text).join(" ");
}
export function signedIn(segs: Signed[], a: number, b: number) {
  return segs.filter((s) => { const m = (s.start + s.end) / 2; return m >= a && m < b; }).map((s) => s.text).join(" ");
}

export function stateOf(ticks: Tick[]): State {
  if (!ticks.length) return "idle";
  const spoken = ticks.filter((k) => k.said.trim());
  if (spoken.length < RULE.rolling) return spoken.length ? "listening" : "idle";
  const last = spoken.slice(-2);
  if (last.every((k) => !k.signed.trim())) return "nosign";
  const s = spoken.slice(-RULE.rolling).map((k) => (k.score ?? 0));
  const mean = s.reduce((x, y) => x + y, 0) / s.length;
  if (mean < RULE.alarmBelow) return "alarm";
  return mean >= RULE.okAt ? "ok" : "unclear";
}
export function rollingMean(ticks: Tick[]) {
  const s = ticks.filter((k) => k.said.trim()).slice(-RULE.rolling).map((k) => k.score ?? 0);
  return s.length ? s.reduce((x, y) => x + y, 0) / s.length : null;
}

// Collects IRIS realtime events (continuous mode) as timed segments on the briefing's clock.
// Segment times are seconds from slr.start; t0 is the briefing time when slr.start was sent.
export class SignedLog {
  segs = new Map<string, Signed>();
  t0 = 0;
  onEvent(e: any, now = 0) {
    if (e.type !== "slr.transcript.delta" && e.type !== "slr.transcript.done") return;
    for (const s of e.segments || []) {
      const key = (e.item_id || "") + ":" + s.id;
      const final = e.type === "slr.transcript.done" || s.status === "final";
      const prev = this.segs.get(key);
      this.segs.set(key, { start: this.t0 + (s.start ?? 0), end: this.t0 + (s.end ?? 0), text: s.text, final, seen: prev && prev.text === s.text ? prev.seen : now });
    }
    // a delta replaces the tentative tail: drop tentative segments not in this delta
    if (e.type === "slr.transcript.delta") {
      const ids = new Set((e.segments || []).map((s: any) => (e.item_id || "") + ":" + s.id));
      for (const [k, v] of this.segs) if (!v.final && k.startsWith((e.item_id || "") + ":") && !ids.has(k)) this.segs.delete(k);
    }
  }
  list(): Signed[] { return [...this.segs.values()].sort((a, b) => a.start - b.start); }
}

export async function scoreWindow(said: string, signed: string): Promise<{ score: number | null; reason: string }> {
  if (!said.trim()) return { score: null, reason: "speaker silent" };
  try {
    const r = await fetch("/api/score", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ said, signed }) });
    const j = await r.json();
    return { score: typeof j.score === "number" ? j.score : null, reason: j.reason || "" };
  } catch { return { score: null, reason: "scorer offline" }; }
}
