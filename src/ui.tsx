import { ReactNode } from "react";
import type { State, Tick, Line, Signed, Detail } from "./lib/meter";
import { shownAt } from "./lib/meter";
import { saidToo, swapped } from "./lib/values";

export const STATE_TEXT: Record<State, { label: string; icon: string; tone: string }> = {
  idle: { label: "Not started", icon: "○", tone: "bg-white text-ink" },
  listening: { label: "Reading the first 30 s", icon: "…", tone: "bg-white text-ink" },
  ok: { label: "No problem found", icon: "✓", tone: "bg-ok text-white" },
  unclear: { label: "Checking", icon: "!", tone: "bg-warn text-white" },
  alarm: { label: "Message does not match", icon: "✕", tone: "bg-bad text-white" },
  nosign: { label: "No signing", icon: "✕", tone: "bg-bad text-white" },
  reversal: { label: "Says the opposite", icon: "⚠", tone: "bg-bad text-white" },
  detail: { label: "Detail does not match", icon: "≠", tone: "bg-bad text-white" },
};

export function StatePill({ state, big = false, idleLabel }: { state: State; big?: boolean; idleLabel?: string }) {
  const s = STATE_TEXT[state];
  return (
    <div role="status" aria-live="polite" className={"inline-flex items-center gap-2 rounded-full font-semibold shadow-sm " + s.tone + (big ? " px-3 py-1.5 text-sm sm:px-4 sm:py-2 sm:text-lg" : " px-3 py-1.5 text-sm")}>
      <span aria-hidden className="font-mono">{s.icon}</span>
      <span>{state === "idle" && idleLabel ? idleLabel : s.label}</span>
    </div>
  );
}
export const BORDER: Record<State, string> = { idle: "#D9D4C9", listening: "#D9D4C9", ok: "#0F7B45", unclear: "#B26B00", alarm: "#C8102E", nosign: "#C8102E", reversal: "#C8102E", detail: "#C8102E" };
export const isRed = (s: State) => s === "alarm" || s === "nosign" || s === "reversal" || s === "detail";

export function Strip({ ticks, length }: { ticks: Tick[]; length: number }) {
  const span = Math.max(length, 1);
  // each mark keeps the colour the page showed at that time; a later answer does not repaint it
  return (
    <div>
    <div className="relative h-3 w-full overflow-hidden rounded-full bg-line" aria-hidden>
      {ticks.map((k, i) => {
        const st = shownAt(ticks, i);
        const c = st === "ok" ? "bg-ok" : st === "unclear" ? "bg-warn" : isRed(st) ? "bg-bad" : "bg-mute/30";
        return <div key={i} className={"absolute top-0 h-full " + c} style={{ left: ((k.b - 10) / span) * 100 + "%", width: (10 / span) * 100 - 0.4 + "%" }} />;
      })}
    </div>
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-mute">
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-ok align-middle" />✓ No problem found</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-warn align-middle" />! Checking</span>
      <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-bad align-middle" />✕ message · ⚠ opposite · ≠ detail does not match</span>
      <span>each mark = 10 s, in the colour shown at that time</span>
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
  const nav = [["/", "Watch", "Watch"], ["/check", "Check a broadcast", "Check"], ["/report", "Report in ASL", "Report"], ["/be", "Sign it yourself", "Try"], ["/how", "How it works", "How"]];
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

// The whole broadcast, with the interpreter boxed in the colour of the verdict.
export function Broadcast({ src, poster, box, vref, color, muted, children, onEnded }: { src: string; poster: string; box: { x: number; y: number; w: number; h: number }; vref: React.RefObject<HTMLVideoElement | null>; color: string; muted: boolean; children?: ReactNode; onEnded?: () => void }) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-[#1d2733] shadow-lg">
      <video ref={vref} src={src} poster={poster} autoPlay muted={muted} playsInline onEnded={onEnded} className="block aspect-video w-full" />
      <div className="pointer-events-none absolute rounded-xl transition-colors" style={{ left: box.x * 100 + "%", top: box.y * 100 + "%", width: box.w * 100 + "%", height: box.h * 100 + "%", boxShadow: "0 0 0 5px " + color }} />
      {children}
    </div>
  );
}

const mmss2 = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
// Places, zones, times and numbers the signing states differently. A big said / signed pair, so it cannot be missed.
// Red only when a second, separate reading of the same signing gives the same wrong value.
export function DetailNotes({ ticks }: { ticks: Tick[] }) {
  const seen = new Map<string, Detail & { a: number; b: number }>();
  for (const t of ticks) if ((t.score ?? 0) >= 45) for (const d of t.details || []) { if (saidToo(t.said, d.said, d.signed)) continue; const s = swapped(d.said, d.signed); if (!s) continue; const k = s.said.join() + "|" + s.signed.join(), old = seen.get(k); if (old?.look !== "confirmed") seen.set(k, { ...d, a: d.a ?? t.a, b: d.b ?? t.b }); }
  const items = [...seen.values()].filter((d) => d.look !== "cleared").sort((x, y) => Number(y.look === "confirmed") - Number(x.look === "confirmed")).slice(0, 2);
  if (!items.length) return null;
  return <>{items.map((d) => {
    const red = d.look === "confirmed";
    return (
      <div key={d.said + d.signed} role={red ? "alert" : undefined} className={"overflow-hidden rounded-2xl border-[3px] bg-white " + (red ? "border-bad" : "border-warn")}>
        <div className={"flex items-center justify-between gap-3 px-5 py-2.5 font-bold text-white " + (red ? "bg-bad" : "bg-warn")}>
          <span className="text-lg">{red ? "≠ These two do not match. Check." : d.look === "pending" ? "! Checking a detail" : "! Check this detail"}</span><span className="font-mono text-sm font-normal">{mmss2(d.a)}-{mmss2(d.b)}</span>
        </div>
        <div className="grid grid-cols-2 divide-x-2 divide-line">
          <div className="p-4 sm:p-5"><div className="text-sm font-semibold text-mute">The official says</div><div className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">{d.said}</div></div>
          <div className="p-4 sm:p-5"><div className="text-sm font-semibold text-mute">The signing says</div><div className={"mt-1 text-2xl font-bold leading-tight sm:text-3xl " + (red ? "text-bad" : "text-warn")}>{d.signed}</div></div>
        </div>
        <p className="border-t-2 border-line px-5 py-3 text-[15px] text-[#555]">{red ? "Two IRIS 5 models read these 10 seconds separately, and both read this value, not the official's. Go by the official's words." : d.look === "pending" ? "A larger IRIS 5 model is reading these 10 seconds again." : "The second reading did not settle it. Sign reading often misses numbers and names, so go by the official's words."}</p>
      </div>);
  })}</>;
}
