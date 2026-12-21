import { useEffect, useMemo, useRef, useState } from "react";
import { loadRuns, Run } from "../runs";
import { stateOf, Tick } from "../lib/meter";
import { BORDER, InsetView, Shell, StatePill, Strip, lastLines, lastSigned, isRed, DetailNotes } from "../ui";
import { Report } from "./Report";
import { RealCases } from "./RealCases";

export default function Watch() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [i, setI] = useState(0);
  const [t, setT] = useState(0);
  const [muted, setMuted] = useState(true);
  const [asl, setAsl] = useState(false);
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => { loadRuns().then(setRuns); }, []);
  const run = runs[i];
  useEffect(() => {
    let raf = 0; const loop = () => { setT(v.current?.currentTime || 0); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [run]);
  const ticks: Tick[] = useMemo(() => (run ? run.ticks.filter((k) => (k.at ?? k.t) <= t) : []), [run, t]);
  const st0 = stateOf(ticks);
  const state = st0 === "idle" && t > 0.5 ? "listening" : st0;
  const flaggedNow = isRed(state) ? [...ticks].reverse().find((k) => k.said && ((k.score ?? 0) < 15 || k.contradiction)) : undefined;
  const [sticky, setSticky] = useState<{ run: string; tick: Tick } | null>(null);
  useEffect(() => { if (flaggedNow && run && (!sticky || sticky.run !== run.id)) setSticky({ run: run.id, tick: flaggedNow }); }, [flaggedNow, run]);
  const flagged = sticky && run && sticky.run === run.id ? sticky.tick : undefined;
  const [ended, setEnded] = useState(false);
  const lastScore = ticks.filter((k) => k.score !== null).slice(-1)[0];

  return (
    <Shell active="/">
      <section className="pt-2 pb-6 sm:pt-6">
        <h1 className="max-w-4xl text-4xl font-bold leading-[1.0] tracking-tight sm:text-6xl">Is the interpreter saying what was said?</h1>
        <p className="mt-4 max-w-2xl text-lg text-mute sm:text-xl">Deaf viewers see it first when the interpreter beside an official is not signing the message. Conveyed reads the signing with Sign-Speak IRIS 5, compares it with what is said, and in under a minute turns what you saw into evidence a hearing office can read.</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a href="/be" className="rounded-full bg-ink px-6 py-3 text-base font-semibold text-white">Be the interpreter</a>
          <a href="/check" className="rounded-full bg-white px-6 py-3 text-base font-semibold shadow-sm">Check a broadcast</a>
          <a href="/report" className="rounded-full bg-white px-6 py-3 text-base font-semibold shadow-sm">Report in ASL</a>
          <a href="#real" className="rounded-full px-3 py-3 text-base font-semibold text-bad underline decoration-2 underline-offset-4">The real 2017 briefing: red in 40 s</a>
          <button onClick={() => setAsl(!asl)} aria-expanded={asl} className="rounded-full px-3 py-3 text-base font-semibold underline decoration-2 underline-offset-4">{asl ? "Hide ASL" : "This page in ASL"}</button>
        </div>
        {asl && (
          <figure className="mt-4 max-w-sm overflow-hidden rounded-2xl bg-white shadow-sm">
            <video src="/media/asl-intro.mp4" autoPlay controls playsInline className="block w-full" />
            <figcaption className="px-4 py-2 text-sm text-mute">Signed by the Sign-Speak avatar from the text above.</figcaption>
          </figure>
        )}
      </section>

      {!run && <div className="aspect-video w-full animate-pulse rounded-3xl bg-white" />}
      {run && (
        <section className="grid items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div>
            <div className="mb-3 flex flex-wrap gap-2" role="tablist" aria-label="Recorded briefings">
              {runs.map((r, k) => <button key={r.id} role="tab" aria-selected={k === i} onClick={() => { setI(k); setEnded(false); }} className={"rounded-full px-4 py-2 text-sm font-semibold " + (k === i ? "bg-ink text-white" : "bg-white shadow-sm")}>{r.title}</button>)}
            </div>
            <InsetView src={run.video} poster={run.poster} inset={run.inset} vref={v} border={BORDER[state]} onEnded={() => setEnded(true)}>
              <div className="absolute left-3 top-3"><StatePill state={state} /></div>
              {ended && <button onClick={() => { const el = v.current; if (el) { el.currentTime = 0; el.play(); setEnded(false); } }} className="absolute bottom-3 right-3 rounded-full bg-white px-4 py-2 text-sm font-semibold shadow">Replay</button>}
            </InsetView>
            <div className="mt-2 flex items-center justify-between text-sm text-mute">
              <span>Interpreter, as cropped from the broadcast</span>
              <button onClick={() => { const el = v.current; if (el) { el.muted = !el.muted; setMuted(el.muted); } }} className="rounded-full bg-white px-3 py-1 font-semibold text-ink shadow-sm">{muted ? "Sound on" : "Sound off"}</button>
            </div>
            <div className="mt-4"><Strip ticks={ticks} length={run.length} /></div>
          </div>
          <div className="space-y-4">
            <div className="rounded-2xl bg-white p-5 shadow-sm sm:p-6">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-mute">Speaker said</div>
              <p className="mt-2 text-xl leading-snug sm:text-2xl">{lastLines(run.said, t, 1) || "…"}</p>
            </div>
            <div className="rounded-2xl bg-white p-5 shadow-sm sm:p-6" style={{ boxShadow: "inset 4px 0 0 " + BORDER[state] }}>
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-mute">
                <span>Interpreter signed, read by IRIS 5</span>
                
              </div>
              <p className="mt-2 text-xl leading-snug sm:text-2xl">{lastSigned(run.signed, t, 1) || "…"}</p>
            </div>
            {flagged && <Report tick={flagged} where={run.where} />}
            <DetailNotes ticks={ticks} />
            <ul className="space-y-1.5 text-[15px] text-[#555]">{run.notes.map((n) => <li key={n}>{n}</li>)}</ul>
            <p className="font-mono text-xs text-mute">Recorded run · {run.recorded}</p>
          </div>
        </section>
      )}
      <RealCases />
    </Shell>
  );
}
