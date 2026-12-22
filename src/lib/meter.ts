// The meter: compares what was said with what the signing conveys.
// Rule (eval/README.md): every 10 s, score the last 30 s block (3 windows of signing read by IRIS 5)
// against the speech from 6 s before the block to 1 s after it. Red when two blocks in a row score below 15,
// or when the last two windows have no signing while there is speech.
import { judgeCode } from "./realtime";
export type Line = { start: number; end: number; text: string };
export type Signed = { start: number; end: number; text: string; final: boolean; seen?: number };
export type Tick = { t: number; at?: number; a: number; b: number; score: number | null; reason: string; said: string; signed: string; winSigned?: string[]; contradiction?: boolean; details?: Detail[] };
// look: what the second reading of the same 10 s said about this difference (see /api/second-look)
export type Detail = { said: string; signed: string; look?: "pending" | "confirmed" | "cleared" | "unsure"; reading?: string; a?: number; b?: number; at?: number };
export type State = "idle" | "listening" | "ok" | "unclear" | "alarm" | "nosign" | "reversal" | "detail";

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
  // a wrong place, time or number that two separate readings of the signing agree on
  // it stays red for a minute after it was signed, so the pill and the message below agree
  if (spoken.some((k) => (k.score ?? 0) >= RULE.okAt && (k.details || []).some((d) => d.look === "confirmed" && last.b - (d.b ?? k.b) <= 60))) return "detail";
  // a different number or time was read and the second look has not settled it: amber, never green
  if (spoken.some((k) => (k.details || []).some((d) => (d.look === "pending" || d.look === "unsure") && last.b - (d.b ?? k.b) <= 60))) return "unclear";
  return (last.score ?? 0) >= RULE.okAt ? "ok" : "unclear";
}
/** The checks as the page knew them at time T: a second look that had not come back yet counts as pending. */
export function asOf(ticks: Tick[], T: number): Tick[] {
  return ticks.filter((k) => (k.at ?? k.t) <= T).map((k) => ({ ...k, details: (k.details || []).map((d) => (d.look && (d.at ?? 0) > T ? { ...d, look: "pending" as const } : d)) }));
}
/** What the page showed while check i was the newest one, so a later answer never repaints an earlier mark. */
export function shownAt(ticks: Tick[], i: number): State {
  const next = ticks[i + 1];
  return stateOf(next ? asOf(ticks.slice(0, i + 1), next.at ?? next.t) : ticks.slice(0, i + 1));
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

// The 10 s window whose reading holds the wrong value: the one sharing most words with it.
export function windowOf(detail: Detail, winSigned: string[]) {
  const w = (s: string) => new Set((s.toLowerCase().match(/[a-z0-9]+/g) || []));
  const want = [...w(detail.signed)]; let best = winSigned.length - 1, top = -1;
  winSigned.forEach((s, i) => { const have = w(s); const n = want.filter((x) => have.has(x)).length; if (n >= top) { top = n; best = i; } });
  return best;
}
export const sameDetail = (a: Detail, b: Detail) => a.said.toLowerCase() === b.said.toLowerCase() && a.signed.toLowerCase() === b.signed.toLowerCase();
export async function lookAgain(d: Detail, clip: Blob): Promise<{ verdict: "confirmed" | "cleared" | "unsure"; reading: string } | null> {
  try {
    const f = new FormData(); f.set("judge", judgeCode()); f.set("item_said", d.said); f.set("item_signed", d.signed); f.set("clip", clip, "window.webm");
    const r = await fetch("/api/second-look", { method: "POST", body: f });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

export async function scoreWindow(said: string, signed: string): Promise<{ score: number | null; reason: string; contradiction?: boolean; details?: Detail[] }> {
  if (!said.trim()) return { score: null, reason: "speaker silent" };
  try {
    const r = await fetch("/api/score", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ said, signed }) });
    const j = await r.json();
    return { score: typeof j.score === "number" ? j.score : null, reason: j.reason || "", contradiction: !!j.contradiction, details: Array.isArray(j.details) ? j.details : [] };
  } catch { return { score: null, reason: "scorer offline" }; }
}
