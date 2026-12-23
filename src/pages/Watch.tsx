import { useEffect, useMemo, useRef, useState } from "react";
import { loadRuns, Run } from "../runs";
import { asOf, stateOf, Tick } from "../lib/meter";
import { firstRed } from "../lib/flag";
import { BORDER, Broadcast, Shell, StatePill, Strip, lastLines, lastSigned, isRed, DetailNotes } from "../ui";
import { Report } from "./Report";
import { RealMessage } from "./RealMessage";

export default function Watch() {
  const [runs, setRuns] = useState<Run[]>([]);
  const [i, setI] = useState(0);
  const [t, setT] = useState(0);
  const [muted, setMuted] = useState(true);
  const [ended, setEnded] = useState(false);
  const [asl, setAsl] = useState(false);
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => { loadRuns().then(setRuns); }, []);
  const run = runs[i];
  useEffect(() => {
    let raf = 0; const loop = () => { setT(v.current?.currentTime || 0); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [run]);
  const ticks: Tick[] = useMemo(() => (run ? asOf(run.ticks, t) : []), [run, t]);
  const st0 = stateOf(ticks);
  const state = st0 === "idle" && t > 0.5 ? "listening" : st0;
  // the first red stays on screen, so a viewer who looks away still gets the message
  const first = useMemo(() => firstRed(ticks), [ticks]);
  const pick = (k: number) => { setI(k); setEnded(false); setT(0); };
  const redAt = useMemo(() => { if (!run) return 0; const all = [...run.ticks.map((k) => k.at ?? k.t), ...run.ticks.flatMap((k) => (k.details || []).map((d) => d.at || 0))].filter(Boolean).sort((a, b) => a - b);
    return all.find((x) => firstRed(asOf(run.ticks, x))) || 0; }, [run]);
  // a run that turns red opens 8 seconds before it does; the whole run is one press away
  const lead = redAt > 8 ? redAt - 8 : 0;
  const mm = (x: number) => Math.floor(x / 60) + ":" + String(Math.floor(x % 60)).padStart(2, "0");
  useEffect(() => { const el = v.current; if (!el || !lead) return; const go = () => { el.currentTime = lead; }; if (el.readyState >= 1) go(); else { el.addEventListener("loadedmetadata", go, { once: true }); return () => el.removeEventListener("loadedmetadata", go); } }, [run, lead]);
  const replay = () => { const el = v.current; if (el) { el.currentTime = 0; el.play(); setEnded(false); } };

  return (
    <Shell active="/">
      <h1 className="pt-2 text-[37px] font-bold leading-[1.04] tracking-tight sm:pt-6 sm:text-[44px] md:text-[56px] lg:text-[68px]"><span className="block">The official says leave by 6.</span> <span className="block">The signing says <span className="text-bad">9.</span></span></h1>
      <section className="grid items-start gap-6 pt-4 pb-7 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div>
          <p className="max-w-[60ch] text-lg text-[#4b4f55]">A Deaf viewer can't hear the 6. An official who doesn't sign can't read the 9. Conveyed reads the signing with Sign-Speak IRIS 5, hears the official, and usually turns red in about a minute when the two do not match. Then the viewer gets what was really said, in English and ASL.</p>
          <p className="mt-3 max-w-[66ch] text-[15px] leading-snug text-[#4b4f55]">The 6 and the 9 are an exercise, signed by an avatar. All our results are from avatar signers: in 12 live runs something was wrong, and 9 turned red. It missed an advisory with every instruction reversed. <a className="underline" href="/how">How we measured</a></p>
          <button onClick={() => setAsl(!asl)} aria-expanded={asl} className="mt-3 text-base font-semibold underline decoration-2 underline-offset-4">{asl ? "Hide the ASL" : "This page in ASL"}</button>
          {asl && <video src="/media/asl-intro.mp4" autoPlay controls playsInline className="mt-3 block w-full max-w-sm rounded-2xl" aria-label="This page in ASL, by Sign-Speak's avatar" />}
          {asl && <p className="mt-1 text-sm text-mute">Signed by Sign-Speak's avatar. No fluent signer has checked it yet.</p>}
        </div>
        <figure className="rounded-2xl bg-white p-5 shadow-sm">
          <p className="mb-2 text-sm font-semibold text-mute">A real case: Hurricane Irma, 2017</p>
          <blockquote className="text-xl font-semibold leading-snug">“I asked other people if the hurricane was actually headed straight for us. I had no idea.”</blockquote>
          <figcaption className="mt-2 text-[15px] leading-snug text-[#4b4f55]">Julie Beacham-Hooie, a deaf resident of Bradenton, Florida, after her county's 2017 Hurricane Irma briefing was signed by a man who was not a qualified interpreter. <a className="underline" href="https://weather.com/news/news/sign-language-pizza-bear-monster-irma" target="_blank" rel="noreferrer">The Weather Channel, 18 Sept 2017</a>. She has no connection to Conveyed.</figcaption>
        </figure>
      </section>

      <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Recorded briefings">
        {runs.map((r, k) => <button key={r.id} role="tab" aria-selected={k === i} onClick={() => pick(k)} className={"shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold " + (k === i ? "bg-ink text-white" : "bg-white shadow-sm")}>{r.title}</button>)}
      </div>
      {!run && <div className="aspect-video w-full rounded-3xl bg-white" />}
      {run && (
        <section className="grid items-start gap-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <div className="lg:sticky lg:top-4">
            <Broadcast key={run.id} src={run.video} poster={run.poster} box={run.box} vref={v} color={BORDER[state]} muted={muted} onEnded={() => setEnded(true)}>
              <div className="absolute left-3 top-3 sm:left-4 sm:top-4"><StatePill state={state} big /></div>
              {ended && <button onClick={replay} className="absolute bottom-3 right-3 rounded-full bg-white px-4 py-2 text-sm font-semibold shadow">Replay</button>}
            </Broadcast>
            <div className="mt-3"><Strip ticks={ticks} length={run.length} /></div>
            <div className="mt-3 flex items-start justify-between gap-4 text-[15px] leading-snug text-[#4b4f55]">
              <p>{run.about}{lead > 0 && <span className="text-mute"> Opens at {mm(lead)} of {mm(run.length)}, just before it turns red.</span>}</p>
              <span className="flex shrink-0 gap-2">{redAt > 0 && (t < lead - 1 ? <button onClick={() => { const el = v.current; if (el) { el.currentTime = lead; el.play(); setEnded(false); } }} className="rounded-full bg-bad px-3 py-1 font-semibold text-white">Skip to the alarm</button>
                : <button onClick={replay} className="rounded-full bg-white px-3 py-1 font-semibold text-ink shadow-sm">From the start</button>)}
              <button onClick={() => setMuted(!muted)} className="shrink-0 rounded-full bg-white px-3 py-1 font-semibold text-ink shadow-sm">{muted ? "Sound on" : "Sound off"}</button></span>
            </div>
          </div>
          <div className="space-y-4">
            {first && <RealMessage state={first.state} tick={first.tick} clip={run.clip} />}
            <DetailNotes ticks={ticks} />
            <div className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="text-sm font-semibold text-mute">{run.labels?.said || "The official is saying"}</div>
              <p className="mt-1 text-xl leading-snug">{lastLines(run.said, t, 1) || "…"}</p>
              <div className="mt-4 border-t-2 border-line pt-4 text-sm font-semibold text-mute">{run.labels?.signed || "The interpreter is signing"}, read by IRIS 5</div>
              <p className="mt-1 text-xl leading-snug" style={{ color: isRed(state) && state !== "detail" ? BORDER[state] : undefined }}>{lastSigned(run.signed, t, 1) || "…"}</p>
            </div>
            {first && <Report tick={first.tick} state={first.state} where={run.where} real={run.clip?.text} />}
            <p className="text-sm text-mute">{run.credit} {run.recorded}</p>
          </div>
        </section>
      )}
      <section className="mt-14 grid gap-4 sm:grid-cols-3">
        {[["/check", "Check a broadcast", "Share the tab, open a video, or use your camera. For any briefing that shows the interpreter; sign reading still makes mistakes."], ["/report", "Report it in ASL", "Sign what you saw. IRIS 5 writes the English, you edit it, and email it to the office that held the briefing."], ["/be", "Sign it yourself", "Turn on your camera and interpret a hurricane advisory. Stay on message, or try to fool it."]].map(([h, a, b]) => (
          <a key={h} href={h} className="rounded-2xl bg-white p-5 shadow-sm hover:shadow-md"><div className="text-xl font-bold">{a}</div><p className="mt-1 text-[15px] leading-snug text-[#4b4f55]">{b}</p></a>))}
      </section>
    </Shell>
  );
}
