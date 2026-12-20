import { useEffect, useRef, useState } from "react";
import { useLive } from "../lib/useLive";
import type { Line } from "../lib/meter";
import { Columns, Shell, StatePill, Strip } from "../ui";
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

  async function camOn() {
    setCamErr("");
    try { const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); setCam(s); }
    catch (e: any) { setCamErr(e?.name === "NotAllowedError" ? "Camera permission was refused. Allow the camera for this site and try again." : "No camera found."); }
  }
  async function go() {
    if (!cam || !brief) return;
    const a = audio.current!;
    a.currentTime = 0;
    await live.start(cam.getVideoTracks()[0], null, () => { a.play(); });
  }
  function end() { live.stop(); audio.current?.pause(); }
  useEffect(() => { const a = audio.current; if (!a) return; const f = () => live.stop(); a.addEventListener("ended", f); return () => a.removeEventListener("ended", f); }, [brief]);

  const said = brief ? brief.lines.filter((l) => l.start <= t).slice(-1).map((l) => l.text).join(" ") : "";
  const flagged = [...live.ticks].reverse().find((k) => k.said && (k.score ?? 0) < 15);
  useEffect(() => { if (live.state === "alarm" || live.state === "nosign") navigator.vibrate?.([300, 120, 300]); }, [live.state]);
  const running = live.status === "live" || live.status === "connecting" || live.status === "waiting";

  return (
    <Shell active="/be">
      <section className="pt-4 pb-5 sm:pt-8">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">You are the interpreter.</h1>
        <p className="mt-3 max-w-2xl text-lg text-mute">A real hurricane advisory plays. Sign it to your camera and the meter stays green. Sign something else and it turns red within about half a minute. IRIS 5 reads your signing live, ten seconds at a time.</p>
      </section>
      <div className="relative overflow-hidden rounded-3xl bg-black shadow-lg">
        <div className="aspect-video w-full bg-[radial-gradient(ellipse_at_30%_40%,#33465c_0%,#1d2733_70%)]">
          <div className="absolute left-3 bottom-3 sm:left-6 sm:bottom-6 max-w-[58%]">
            <div className="mb-2 inline-block rounded bg-bad px-2 py-0.5 text-[11px] font-bold tracking-widest text-white sm:text-xs">ADVISORY</div>
            <p className="text-lg font-semibold leading-snug text-white sm:text-3xl">{said || (brief ? brief.title : "")}</p>
          </div>
        </div>
        <div className="absolute bottom-3 right-3 w-[34%] overflow-hidden rounded-xl border-[3px] bg-black sm:bottom-5 sm:right-5"
          style={{ borderColor: live.state === "alarm" || live.state === "nosign" ? "#C8102E" : live.state === "ok" ? "#0F7B45" : "rgba(255,255,255,.8)" }}>
          {cam ? <video ref={me} autoPlay muted playsInline className="block aspect-[4/3] w-full -scale-x-100 object-cover" /> :
            <button onClick={camOn} className="flex aspect-[4/3] w-full items-center justify-center bg-white/10 px-3 text-center text-sm font-semibold text-white sm:text-base">Turn on your camera</button>}
        </div>
        <div className="absolute left-3 top-3 sm:left-5 sm:top-5"><StatePill state={live.state} big /></div>
      </div>
      {brief && <audio ref={audio} src={brief.audio} preload="auto" />}
      <div className="mt-3"><Strip ticks={live.ticks} length={brief?.length || 90} /></div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!running ? (
          <button disabled={!cam || !brief} onClick={go} className="rounded-full bg-ink px-6 py-3 font-semibold text-white disabled:opacity-40">{live.status === "ended" ? "Start again" : "Start the briefing"}</button>
        ) : (
          <button onClick={end} className="rounded-full bg-white px-6 py-3 font-semibold shadow-sm">Stop</button>
        )}
        <span className="text-sm text-mute">{live.status === "connecting" ? "Connecting to Sign-Speak…" : live.status === "waiting" ? "Waiting for a live slot…" : live.status === "live" ? "Live · IRIS 5 is reading your signing" : !cam ? "Turn on your camera first." : ""}</span>
      </div>
      {(camErr || live.error) && <p className="mt-3 rounded-xl bg-white p-4 text-bad">{camErr || live.error}</p>}
      <div className="mt-4"><Columns said={live.saidNow} signed={live.signedNow} last={live.ticks.filter((k) => k.score !== null).slice(-1)[0]} /></div>
      {flagged && (live.state === "alarm" || live.state === "nosign") && <div className="mt-4"><Report tick={flagged} where={brief?.where || "briefing"} /></div>}
      {brief && <p className="mt-4 text-sm text-mute">{brief.credit}</p>}
    </Shell>
  );
}
