import { useEffect, useRef, useState } from "react";
import { useLive } from "../lib/useLive";
import type { Line } from "../lib/meter";
import { Columns, Shell, StatePill, Strip } from "../ui";
import { Report } from "./Report";

type Brief = { title: string; where: string; audio: string; video: string; lines: Line[]; length: number; credit: string };

export default function Be() {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [cam, setCam] = useState<MediaStream | null>(null);
  const [camErr, setCamErr] = useState("");
  const audio = useRef<HTMLAudioElement>(null);
  const prog = useRef<HTMLVideoElement>(null);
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
    const a = audio.current!, p = prog.current!;
    a.currentTime = 0; p.currentTime = 0;
    await live.start(cam.getVideoTracks()[0], null, () => { a.play(); p.play(); });
  }
  function end() { live.stop(); audio.current?.pause(); prog.current?.pause(); }
  useEffect(() => { const a = audio.current; if (!a) return; const f = () => live.stop(); a.addEventListener("ended", f); return () => a.removeEventListener("ended", f); }, [brief]);

  const said = brief ? brief.lines.filter((l) => l.start <= t).slice(-1).map((l) => l.text).join(" ") : "";
  const flagged = [...live.ticks].reverse().find((k) => k.score !== null && k.score < 25);
  const running = live.status === "live" || live.status === "connecting" || live.status === "waiting";

  return (
    <Shell active="/be">
      <section className="pt-4 pb-5 sm:pt-8">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">You are the interpreter.</h1>
        <p className="mt-3 max-w-2xl text-lg text-mute">A real hurricane advisory plays. Sign it to your camera and the meter stays green. Sign something else and watch it turn red. IRIS 5 reads your signing live.</p>
      </section>
      <div className="relative overflow-hidden rounded-3xl bg-black shadow-lg">
        {brief && <video ref={prog} src={brief.video} muted playsInline loop className="block aspect-video w-full object-cover opacity-90" />}
        {!brief && <div className="aspect-video w-full" />}
        <div className="absolute bottom-3 right-3 w-[34%] overflow-hidden rounded-xl border-[3px] bg-black sm:bottom-5 sm:right-5"
          style={{ borderColor: live.state === "alarm" || live.state === "nosign" ? "#C8102E" : live.state === "ok" ? "#0F7B45" : "rgba(255,255,255,.8)" }}>
          {cam ? <video ref={me} autoPlay muted playsInline className="block aspect-[4/3] w-full -scale-x-100 object-cover" /> :
            <button onClick={camOn} className="flex aspect-[4/3] w-full items-center justify-center bg-white/10 px-3 text-center text-sm font-semibold text-white sm:text-base">Turn on your camera</button>}
        </div>
        <div className="absolute left-3 top-3 sm:left-5 sm:top-5"><StatePill state={live.state} big /></div>
        {said && <div className="absolute bottom-3 left-3 max-w-[58%] rounded-lg bg-black/70 px-3 py-2 text-sm text-white sm:bottom-5 sm:left-5 sm:text-lg">{said}</div>}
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
