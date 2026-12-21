import { ReactNode } from "react";
import type { State, Tick, Line, Signed } from "./lib/meter";
import { stateOf } from "./lib/meter";

export const STATE_TEXT: Record<State, { label: string; icon: string; tone: string }> = {
  idle: { label: "Not started", icon: "○", tone: "bg-white text-ink" },
  listening: { label: "Reading the first 30 s", icon: "…", tone: "bg-white text-ink" },
  ok: { label: "No problem found", icon: "✓", tone: "bg-ok text-white" },
  unclear: { label: "Checking", icon: "!", tone: "bg-warn text-white" },
  alarm: { label: "Not conveying", icon: "✕", tone: "bg-bad text-white" },
  nosign: { label: "No signing", icon: "✕", tone: "bg-bad text-white" },
  reversal: { label: "Says the opposite?", icon: "⚠", tone: "bg-bad text-white" },
};

export function StatePill({ state, big = false, idleLabel }: { state: State; big?: boolean; idleLabel?: string }) {
  const s = STATE_TEXT[state];
  return (
    <div role="status" aria-live="polite" className={"inline-flex items-center gap-2 rounded-full font-semibold shadow-sm " + s.tone + (big ? " px-4 py-2 text-lg" : " px-3 py-1.5 text-sm")}>
      <span aria-hidden className="font-mono">{s.icon}</span>
      <span>{state === "idle" && idleLabel ? idleLabel : s.label}</span>
    </div>
  );
}
export const BORDER: Record<State, string> = { idle: "#D9D4C9", listening: "#D9D4C9", ok: "#0F7B45", unclear: "#B26B00", alarm: "#C8102E", nosign: "#C8102E", reversal: "#C8102E" };
export const isRed = (s: State) => s === "alarm" || s === "nosign" || s === "reversal";

export function Strip({ ticks, length }: { ticks: Tick[]; length: number }) {
  const span = Math.max(length, 1);
  // each window is coloured by the meter's state once that window was scored (rolling rule), not by its single score
  return (
    <div>
    <div className="relative h-3 w-full overflow-hidden rounded-full bg-line" aria-hidden>
      {ticks.map((k, i) => {
        const st = stateOf(ticks.slice(0, i + 1));
        const c = st === "ok" ? "bg-ok" : st === "unclear" ? "bg-warn" : st === "alarm" || st === "nosign" || st === "reversal" ? "bg-bad" : "bg-mute/30";
        return <div key={i} className={"absolute top-0 h-full " + c} style={{ left: ((k.b - 10) / span) * 100 + "%", width: (10 / span) * 100 - 0.4 + "%" }} />;
      })}
    </div>
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-mute">
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-ok align-middle" />✓ No problem found</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-warn align-middle" />! Checking</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-bad align-middle" />✕ Not conveying · ⚠ says the opposite</span>
      <span>each mark = 10 s; each check reads the last 30 s</span>
    </div>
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
  const nav = [["/", "Watch", "Watch"], ["/be", "Be the interpreter", "Try"], ["/check", "Check a broadcast", "Check"], ["/report", "Report in ASL", "Report"], ["/how", "How it works", "How"]];
  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4">
        <a href="/" className="text-xl font-bold tracking-tight">Conveyed<span className="text-bad">.</span></a>
        <nav className="flex flex-wrap gap-1 text-sm">
          {nav.map(([h, l, s]) => (
            <a key={h} href={h} className={"rounded-full px-3 py-1.5 " + (active === h ? "bg-ink text-white" : "text-ink hover:bg-white")}><span className="hidden sm:inline">{l}</span><span className="sm:hidden">{s}</span></a>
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

export function InsetView({ src, poster, inset, vref, border, children, onEnded }: { src: string; poster?: string; inset: { x: number; y: number; w: number; h: number }; vref: React.RefObject<HTMLVideoElement | null>; border: string; children?: ReactNode; onEnded?: () => void }) {
  const aspect = (inset.w * 16) / (inset.h * 9);
  const vw = 100 / inset.w;
  const top = -((inset.y * 9) / 16) / (inset.w / aspect) * 100;
  return (
    <div className="relative w-full overflow-hidden rounded-3xl bg-[#2b3a4a] shadow-lg" style={{ aspectRatio: String(aspect), outline: "4px solid " + border, outlineOffset: "-4px" }}>
      <video ref={vref} src={src} poster={poster} autoPlay muted playsInline onEnded={onEnded} className="absolute max-w-none" style={{ width: vw + "%", left: -(inset.x / inset.w) * 100 + "%", top: top + "%" }} />
      {children}
    </div>
  );
}

const mmss2 = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
// Places, zones, times and numbers the signing states differently. Never part of the alarm: the reader misreads them.
export function DetailNotes({ ticks }: { ticks: Tick[] }) {
  const seen = new Map<string, { said: string; signed: string; a: number; b: number }>();
  for (const t of ticks) for (const d of t.details || []) { const k = (d.said + "|" + d.signed).toLowerCase(); if (!seen.has(k)) seen.set(k, { ...d, a: t.a, b: t.b }); }
  const items = [...seen.values()].slice(-3);
  if (!items.length) return null;
  return (
    <div className="rounded-2xl border-2 border-warn bg-white p-5">
      <div className="text-lg font-bold text-warn">Check these details</div>
      <ul className="mt-2 space-y-1.5 text-base">{items.map((d) => <li key={d.said + d.signed}>Said <b>“{d.said}”</b>, signed <b>“{d.signed}”</b> <span className="font-mono text-sm text-mute">{mmss2(d.a)}-{mmss2(d.b)}</span></li>)}</ul>
      <p className="mt-2 text-[15px] text-[#555]">The sign reader often misreads numbers and names, so these never turn the meter red on their own. A fluent signer should check them.</p>
    </div>
  );
}
