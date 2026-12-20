// The meter: compares what was said with what the signing conveys.
// Rule pre-registered in eval/PREREG2.md: every 10 s, score the last 30 s block (3 windows of signing read by IRIS 5)
// against the speech from 6 s before the block to 1 s after it. Red when two blocks in a row score below 15,
// or when the last two windows have no signing while there is speech.
export type Line = { start: number; end: number; text: string };
export type Signed = { start: number; end: number; text: string; final: boolean; seen?: number };
export type Tick = { t: number; at?: number; a: number; b: number; score: number | null; reason: string; said: string; signed: string; winSigned?: string[]; contradiction?: boolean; details?: Detail[] };
export type Detail = { said: string; signed: string };
export type State = "idle" | "listening" | "ok" | "unclear" | "alarm" | "nosign" | "reversal";

export const RULE = {
  window: 10,           // seconds per window (one utterance for IRIS 5)
  block: 3,             // windows per scored block
  saidBefore: 6,        // speech starts this much earlier (interpreters lag)
  saidAfter: 1,
  settle: 5,
  alarmBelow: 15,       // two blocks in a row below this = not conveying
  okAt: 45,             // last block at or above this = conveying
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
  if (!spoken.length) return "listening";
  const last = spoken[spoken.length - 1];
  const w = last.winSigned || [];
  if (w.length >= 2 && w.slice(-2).every((s) => !s.trim())) return "nosign";
  const two = spoken.slice(-2);
  if (two.length === 2 && two.every((k) => (k.score ?? 100) < RULE.alarmBelow)) return "alarm";
  if (two.length === 2 && two.every((k) => k.contradiction)) return "reversal";
  return (last.score ?? 0) >= RULE.okAt ? "ok" : "unclear";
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

export async function scoreWindow(said: string, signed: string): Promise<{ score: number | null; reason: string; contradiction?: boolean; details?: Detail[] }> {
  if (!said.trim()) return { score: null, reason: "speaker silent" };
  try {
    const r = await fetch("/api/score", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ said, signed }) });
    const j = await r.json();
    return { score: typeof j.score === "number" ? j.score : null, reason: j.reason || "", contradiction: !!j.contradiction, details: Array.isArray(j.details) ? j.details : [] };
  } catch { return { score: null, reason: "scorer offline" }; }
}
