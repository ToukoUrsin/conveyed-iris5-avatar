import { useEffect, useMemo, useRef, useState } from "react";
import { loadRuns, Run } from "../runs";
import { stateOf, Tick } from "../lib/meter";
import { Columns, Shell, StatePill, Strip, lastLines, lastSigned } from "../ui";
import { Report } from "./Report";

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
    const el = v.current; if (!el) return;
    let raf = 0; const loop = () => { setT(el.currentTime); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [run]);
  const ticks: Tick[] = useMemo(() => (run ? run.ticks.filter((k) => (k.at ?? k.t) <= t) : []), [run, t]);
  const state = stateOf(ticks);
  const flagged = [...ticks].reverse().find((k) => k.said && (k.score ?? 0) < 15);

  return (
    <Shell active="/">
      <section className="pt-4 pb-6 sm:pt-8">
        <h1 className="max-w-3xl text-4xl font-bold leading-[1.02] tracking-tight sm:text-6xl">Is the interpreter saying what was said?</h1>
        <p className="mt-4 max-w-2xl text-lg text-mute sm:text-xl">Conveyed reads the ASL interpreter of a live briefing with Sign-Speak IRIS 5 and shows, within about half a minute, when the signing stops carrying the speaker's message.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href="/be" className="rounded-full bg-ink px-6 py-3 text-base font-semibold text-white">Be the interpreter</a>
          <a href="/check" className="rounded-full bg-white px-6 py-3 text-base font-semibold shadow-sm">Check a broadcast</a>
          <button onClick={() => setAsl(!asl)} aria-expanded={asl} className="rounded-full px-4 py-3 text-base font-semibold text-ink underline decoration-2 underline-offset-4">{asl ? "Hide ASL" : "This page in ASL"}</button>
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
        <section>
          <div className="relative overflow-hidden rounded-3xl bg-black shadow-lg">
            <video ref={v} src={run.video} poster={run.poster} className="block aspect-video w-full object-cover" autoPlay muted playsInline loop controls={false} />
            <div className={"pointer-events-none absolute rounded-lg border-[3px] transition-colors " + (state === "alarm" || state === "nosign" ? "border-bad" : state === "ok" ? "border-ok" : "border-white/70")}
              style={{ left: run.inset.x * 100 + "%", top: run.inset.y * 100 + "%", width: run.inset.w * 100 + "%", height: run.inset.h * 100 + "%" }} />
            <div className="absolute left-3 top-3 sm:left-5 sm:top-5"><StatePill state={state} big /></div>
            <div className="absolute left-3 top-[22%] hidden max-w-[56%] sm:left-6 sm:block">
              <div className="mb-2 inline-block rounded bg-white/15 px-2 py-0.5 text-xs font-semibold tracking-widest text-white/80">SPEAKER</div>
              <p className="text-2xl font-semibold leading-snug text-white lg:text-3xl">{lastLines(run.said, t, 1)}</p>
            </div>
            <div className="absolute bottom-3 left-3 rounded-md bg-black/55 px-2 py-1 font-mono text-[11px] text-white/90 sm:bottom-4 sm:left-5">Recorded run · {run.recorded}</div>
            <button onClick={() => { const el = v.current; if (el) { el.muted = !el.muted; setMuted(el.muted); } }} className="absolute bottom-3 right-3 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white sm:bottom-4 sm:right-5">{muted ? "Sound on" : "Sound off"}</button>
          </div>
          <div className="mt-3"><Strip ticks={ticks} length={run.length} /></div>
          <div className="mt-4"><Columns said={lastLines(run.said, t)} signed={lastSigned(run.signed, t)} last={ticks.filter(k=>k.score!==null).slice(-1)[0]} /></div>
          {flagged && (state === "alarm" || state === "nosign") && <div className="mt-4"><Report tick={flagged} where={run.where} /></div>}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-mute">
            <span>{run.title} · {run.where}</span>
            <div className="flex gap-2">
              {runs.map((r, k) => <button key={r.id} onClick={() => { setI(k); }} className={"rounded-full px-3 py-1 " + (k === i ? "bg-ink text-white" : "bg-white")}>{r.title}</button>)}
            </div>
          </div>
          <ul className="mt-3 space-y-1 text-sm text-mute">{run.notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </section>
      )}
    </Shell>
  );
}
