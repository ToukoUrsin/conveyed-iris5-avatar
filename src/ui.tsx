import { ReactNode } from "react";
import type { State, Tick, Line, Signed } from "./lib/meter";
import { stateOf } from "./lib/meter";

export const STATE_TEXT: Record<State, { label: string; sub: string; tone: string }> = {
  idle: { label: "Ready", sub: "Start the briefing", tone: "bg-white text-ink" },
  listening: { label: "Reading", sub: "The first 30 seconds set the baseline", tone: "bg-white text-ink" },
  ok: { label: "Conveying", sub: "The signing carries what is being said", tone: "bg-ok text-white" },
  unclear: { label: "Checking", sub: "The signing matches the speech only in part", tone: "bg-warn text-white" },
  alarm: { label: "Not conveying", sub: "The signing is not carrying the message", tone: "bg-bad text-white" },
  nosign: { label: "No signing", sub: "Speech is going on, nothing is signed", tone: "bg-bad text-white" },
};

export function StatePill({ state, big = false }: { state: State; big?: boolean }) {
  const s = STATE_TEXT[state];
  return (
    <div role="status" aria-live="polite" className={"inline-flex items-center gap-3 rounded-full shadow-sm " + s.tone + (big ? " px-6 py-3" : " px-4 py-2")}>
      <span className={"rounded-full " + (state === "ok" || state === "alarm" || state === "nosign" || state === "unclear" ? "bg-white/90" : "bg-ink") + (big ? " h-3 w-3" : " h-2.5 w-2.5")} />
      <span className={(big ? "text-2xl" : "text-base") + " font-semibold tracking-tight"}>{s.label}</span>
    </div>
  );
}

export function Strip({ ticks, length }: { ticks: Tick[]; length: number }) {
  const span = Math.max(length, 1);
  // each window is coloured by the meter's state once that window was scored (rolling rule), not by its single score
  return (
    <div className="relative h-3 w-full overflow-hidden rounded-full bg-line" aria-hidden>
      {ticks.map((k, i) => {
        const st = stateOf(ticks.slice(0, i + 1));
        const c = st === "ok" ? "bg-ok" : st === "unclear" ? "bg-warn" : st === "alarm" || st === "nosign" ? "bg-bad" : "bg-mute/30";
        return <div key={i} className={"absolute top-0 h-full " + c} style={{ left: (k.a / span) * 100 + "%", width: ((k.b - k.a) / span) * 100 - 0.4 + "%" }} />;
      })}
    </div>
  );
}

export function Columns({ said, signed, last }: { said: string; signed: string; last?: Tick }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-mute">Said</div>
        <p className="text-lg leading-snug sm:text-xl">{said || <span className="text-mute">…</span>}</p>
      </div>
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.14em] text-mute">
          <span>Signed, as read by IRIS 5</span>
          {last && last.score !== null && <span className="font-mono normal-case tracking-normal">match {Math.round(last.score)}</span>}
        </div>
        <p className="text-lg leading-snug sm:text-xl">{signed || <span className="text-mute">…</span>}</p>
      </div>
    </div>
  );
}

export function Shell({ children, active }: { children: ReactNode; active?: string }) {
  const nav = [["/", "Watch"], ["/be", "Be the interpreter"], ["/check", "Check a broadcast"], ["/how", "How it works"]];
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4">
        <a href="/" className="text-xl font-bold tracking-tight">Conveyed<span className="text-bad">.</span></a>
        <nav className="flex flex-wrap gap-1 text-sm">
          {nav.map(([h, l]) => (
            <a key={h} href={h} className={"rounded-full px-3 py-1.5 " + (active === h ? "bg-ink text-white" : "text-ink hover:bg-white")}>{l}</a>
          ))}
        </nav>
      </header>
      {children}
    </div>
  );
}

export function lastLines(lines: Line[], t: number, n = 2) {
  return lines.filter((l) => l.start <= t).slice(-n).map((l) => l.text).join(" ");
}
export function lastSigned(s: (Signed & { seen?: number })[], t: number, n = 2) {
  return s.filter((x) => (x.seen ?? x.end) <= t).slice(-n).map((x) => x.text).join(" ");
}
