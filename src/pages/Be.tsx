import { useEffect, useRef, useState } from "react";
import { useLive } from "../lib/useLive";
import type { Line } from "../lib/meter";
import { BORDER, Shell, StatePill, Strip } from "../ui";
import { Report } from "./Report";

type Brief = { title: string; where: string; audio: string; lines: Line[]; length: number; credit: string };

export default function Be() {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [camErr, setCamErr] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const me = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  useEffect(() => { fetch("/media/be/brief.json").then((r) => r.json()).then(setBrief).catch(() => {}); }, []);
  const live = useLive({ clock: () => audio.current?.currentTime || 0, script: brief?.lines });
  useEffect(() => { if (me.current && cam) me.current.srcObject = cam; }, [cam]);
  useEffect(() => { let raf = 0; const f = () => { setT(audio.current?.currentTime || 0); raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf); }, []);
  useEffect(() => () => cam?.getTracks().forEach((x) => x.stop()), [cam]);
  useEffect(() => { if (live.state === "alarm" || live.state === "nosign") navigator.vibrate?.([300, 120, 300]); }, [live.state]);
  useEffect(() => { const a = audio.current; if (!a) return; const f = () => setTimeout(() => live.stop(), 12000); a.addEventListener("ended", f); return () => a.removeEventListener("ended", f); }, [brief]);

  async function camOn() {
    setCamErr("");
    try { const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); setCam(s); }
    catch (e: any) { setCamErr(e?.name === "NotAllowedError" ? "Camera permission was refused. Allow the camera for this site and try again." : "No camera found on this device."); }
  }
  async function go() {
    if (!cam || !brief) return;
    const a = audio.current!; a.currentTime = 0;
    await live.start(cam.getVideoTracks()[0], null, () => { a.play(); });
  }
  function end() { live.stop(); audio.current?.pause(); }

  const said = brief ? brief.lines.filter((l) => l.start <= t).slice(-1).map((l) => l.text).join(" ") : "";
  const next = brief ? brief.lines.find((l) => l.start > t) : null;
  const flagged = [...live.ticks].reverse().find((k) => k.said && (k.score ?? 0) < 15);
  const running = live.status === "live" || live.status === "connecting" || live.status === "waiting";

  return (
    <Shell active="/be">
      <section className="pt-2 pb-5 sm:pt-6">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">You are the interpreter.</h1>
        <p className="mt-3 max-w-2xl text-lg text-mute">A real hurricane advisory plays, line by line. Sign it to your camera and the meter stays green. Sign something else and it turns red within about half a minute. IRIS 5 reads your signing live, ten seconds at a time.</p>
      </section>
      <section className="grid items-start gap-6 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          <div className="relative w-full overflow-hidden rounded-3xl bg-[#2b3a4a] shadow-lg" style={{ aspectRatio: "4/3", outline: "4px solid " + BORDER[live.state], outlineOffset: "-4px" }}>
            {cam ? <video ref={me} autoPlay muted playsInline className="absolute inset-0 h-full w-full -scale-x-100 object-cover" /> : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
                <p className="text-lg">Your camera is the interpreter tile.</p>
                <button onClick={camOn} className="rounded-full bg-white px-6 py-3 text-base font-semibold text-ink">Turn on camera</button>
              </div>)}
            <div className="absolute left-3 top-3"><StatePill state={live.state} idleLabel={cam ? "Ready" : "Camera off"} /></div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {!running ? (
              <button disabled={!cam || !brief} onClick={go} className="rounded-full bg-ink px-6 py-3 font-semibold text-white disabled:bg-[#6B6B6B]">{live.status === "ended" ? "Start again" : "Start the advisory"}</button>
            ) : (
              <button onClick={end} className="rounded-full bg-white px-6 py-3 font-semibold shadow-sm">Stop</button>
            )}
            <span className="text-[15px] text-[#555]">{live.status === "connecting" ? "Connecting to Sign-Speak…" : live.status === "waiting" ? "Waiting for a live slot…" : live.status === "live" ? "Live · IRIS 5 is reading your signing" : !cam ? "Turn on the camera first." : "About 75 seconds."}</span>
          </div>
          {(camErr || live.error) && <p className="mt-3 rounded-xl bg-white p-4 text-bad">{camErr || live.error}</p>}
          <div className="mt-4"><Strip ticks={live.ticks} length={brief?.length || 75} /></div>
        </div>
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#1d2733] p-5 text-white shadow-sm sm:p-6">
            <div className="text-xs font-semibold uppercase tracking-[0.12em] text-white/70">Advisory · sign this</div>
            <p className="mt-2 text-2xl font-semibold leading-snug sm:text-3xl">{said || (brief ? "Press Start. The first line appears here." : "")}</p>
            {next && live.status === "live" && <p className="mt-3 text-base text-white/60">Next: {next.text}</p>}
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-sm sm:p-6" style={{ boxShadow: "inset 4px 0 0 " + BORDER[live.state] }}>
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-[0.12em] text-mute">
              <span>Your signing, read by IRIS 5</span>
              {live.ticks.filter((k) => k.score !== null).slice(-1).map((k) => <span key={k.a} className="font-mono text-sm normal-case tracking-normal text-ink">meaning match {Math.round(k.score!)}/100</span>)}
            </div>
            <p className="mt-2 text-xl leading-snug sm:text-2xl">{live.signedNow || "…"}</p>
          </div>
          {flagged && (live.state === "alarm" || live.state === "nosign") && <Report tick={flagged} where={brief?.where || "advisory"} />}
          {brief && <p className="text-[15px] text-[#555]">{brief.credit}</p>}
        </div>
      </section>
      {brief && <audio ref={audio} src={brief.audio} preload="auto" />}
    </Shell>
  );
}
