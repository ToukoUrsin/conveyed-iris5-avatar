// The meter: compares what was said with what the signing conveys, over rolling windows.
export type Line = { start: number; end: number; text: string };
export type Signed = { t: number; text: string };
export type Tick = { t: number; score: number | null; reason: string; said: string; signed: string };
export type State = "idle" | "listening" | "ok" | "unclear" | "alarm" | "nosign";

export const RULE = {
  tickEvery: 3,        // seconds between checks
  saidBack: 16,        // speech window: [t - saidBack, t - saidLag]
  saidLag: 0.5,
  signedBack: 12,      // signing window: [t - signedBack, t]
  okAt: 50,            // mean of last 3 checks at or above: conveying
  alarmBelow: 25,      // mean of last 3 checks below: not conveying
  fastAlarm: 15,       // two checks in a row below this: not conveying at once
  noSignTicks: 3,      // checks in a row with speech and no signing
};

export function saidText(lines: Line[], t: number) {
  return lines.filter((l) => l.end > t - RULE.saidBack && l.start < t - RULE.saidLag).map((l) => l.text).join(" ");
}
export function signedText(signed: Signed[], t: number) {
  return signed.filter((s) => s.t > t - RULE.signedBack && s.t <= t).map((s) => s.text).join(" ");
}

export function stateOf(ticks: Tick[]): State {
  const scored = ticks.filter((k) => k.score !== null);
  if (!scored.length) return ticks.length ? "listening" : "idle";
  const last = ticks.slice(-RULE.noSignTicks);
  if (last.length === RULE.noSignTicks && last.every((k) => k.said && !k.signed)) return "nosign";
  const s = scored.slice(-3).map((k) => k.score as number);
  const mean = s.reduce((a, b) => a + b, 0) / s.length;
  const two = scored.slice(-2).map((k) => k.score as number);
  if (two.length === 2 && two.every((x) => x < RULE.fastAlarm)) return "alarm";
  if (s.length >= 2 && mean < RULE.alarmBelow) return "alarm";
  if (mean >= RULE.okAt) return "ok";
  return s.length < 2 ? "listening" : "unclear";
}

// Collects IRIS realtime events (continuous mode) as signed text on the briefing's clock.
export class SignedLog {
  finals = new Map<string, Signed>();
  tentative: Signed = { t: 0, text: "" };
  onEvent(e: any, now: number) {
    if (e.type === "slr.transcript.delta" || e.type === "slr.transcript.done") {
      const segs: any[] = e.segments || [];
      let tent = "";
      for (const s of segs) {
        if (e.type === "slr.transcript.done" || s.status === "final") {
          const key = (e.item_id || "") + ":" + s.id;
          if (!this.finals.has(key)) this.finals.set(key, { t: now, text: s.text });
        } else tent += (tent ? " " : "") + s.text;
      }
      if (!segs.length && e.text) tent = e.text;
      this.tentative = { t: now, text: e.type === "slr.transcript.done" ? "" : tent };
    }
  }
  list(now: number): Signed[] {
    const out = [...this.finals.values()];
    if (this.tentative.text && now - this.tentative.t < 6) out.push({ t: now, text: this.tentative.text });
    return out.sort((a, b) => a.t - b.t);
  }
}

export async function scoreWindow(said: string, signed: string): Promise<{ score: number | null; reason: string }> {
  if (!said.trim()) return { score: null, reason: "speaker silent" };
  if (!signed.trim()) return { score: null, reason: "no signing read" };
  try {
    const r = await fetch("/api/score", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ said, signed }) });
    const j = await r.json();
    return { score: typeof j.score === "number" ? j.score : null, reason: j.reason || "" };
  } catch { return { score: null, reason: "scorer offline" }; }
}
