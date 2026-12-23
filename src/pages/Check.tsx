import { useEffect, useRef, useState } from "react";
import { cropTrack, useLive } from "../lib/useLive";
import { Columns, Shell, StatePill, Strip, isRed, DetailNotes } from "../ui";
import { Report } from "./Report";
import { RealMessage } from "./RealMessage";
import { firstRed } from "../lib/flag";

type Box = { x: number; y: number; w: number; h: number };

export default function Check() {
  const v = useRef<HTMLVideoElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<"none" | "tab" | "file" | "camera">("none");
  const [box, setBox] = useState<Box>({ x: 0.645, y: 0.22, w: 0.325, h: 0.68 });
  const boxRef = useRef(box); boxRef.current = box;
  const [err, setErr] = useState("");
  const t0 = useRef(0);
  const crop = useRef<{ track: MediaStreamTrack; stop: () => void } | null>(null);
  const stream = useRef<MediaStream | null>(null);
  // the sound of a video file: Chrome gives it directly; Safari and Firefox need the Web Audio route
  const webAudio = useRef<{ ctx: AudioContext; out: MediaStreamAudioDestinationNode } | null>(null);
  function fileSound(el: HTMLVideoElement): MediaStreamTrack | null {
    try {
      if (!webAudio.current && (el as any).captureStream) return ((el as any).captureStream() as MediaStream).getAudioTracks()[0] || null;
      if (!webAudio.current) {
        const ctx = new AudioContext(), node = ctx.createMediaElementSource(el), out = ctx.createMediaStreamDestination();
        node.connect(out); node.connect(ctx.destination); webAudio.current = { ctx, out };
      }
      webAudio.current.ctx.resume(); return webAudio.current.out.stream.getAudioTracks()[0] || null;
    } catch { return null; }
  }
  const live = useLive({ interim: false, clock: () => (src === "file" ? v.current?.currentTime || 0 : (performance.now() - t0.current) / 1000) });

  async function useTab() {
    setErr("");
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true } as any);
      stream.current = s; v.current!.srcObject = s; v.current!.muted = true; await v.current!.play(); setSrc("tab");
      if (!s.getAudioTracks().length) setErr("No tab audio was shared, so the speaker cannot be heard. Share again and tick 'Also share tab audio'.");
    } catch { setErr("Sharing was cancelled."); }
  }
  // a camera pointed at the screen: the back camera for the picture, the microphone for the official
  async function useCamera() {
    setErr("");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
      stream.current?.getTracks().forEach((x) => x.stop());
      stream.current = s; v.current!.srcObject = s; v.current!.muted = true; await v.current!.play(); setSrc("camera");
    } catch { setErr("The camera and microphone could not be opened. Allow both for this site and try again."); }
  }
  function useFile(f: File) {
    setErr(""); const el = v.current!; el.srcObject = null; el.src = URL.createObjectURL(f); el.muted = false; setSrc("file");
  }
  // two recorded briefings to try the live check on, when there is nothing on TV
  function useSample(id: string, b: Box) {
    setErr(""); stream.current?.getTracks().forEach((x) => x.stop()); const el = v.current!; el.srcObject = null; el.src = "/media/briefings/" + id + ".mp4"; el.muted = false; setBox(b); setSrc("file");
  }
  async function start() {
    const el = v.current!; setErr("");
    crop.current = cropTrack(el, () => boxRef.current);
    // no sound means nothing to compare the signing with: stop here, before a live session is opened
    const audio = src === "tab" || src === "camera" ? stream.current?.getAudioTracks()[0] || null : fileSound(el);
    if (!audio) {
      crop.current.stop(); crop.current = null;
      setErr(src === "tab" ? "No tab audio was shared, so there is nothing to compare the signing with. Share again and tick 'Also share tab audio'." : src === "camera" ? "The microphone is off, so the official cannot be heard. Allow it and try again." : "No sound could be read from this video, so there is nothing to compare the signing with. If the video has sound, use Chrome or Edge.");
      return;
    }
    t0.current = performance.now();
    await live.start(crop.current!.track, audio, () => { if (src === "file") { el.currentTime = 0; el.play(); el.onended = () => setTimeout(() => stop(), 12000); } });
  }
  function stop() { live.stop(); crop.current?.stop(); v.current?.pause(); }
  useEffect(() => () => { crop.current?.stop(); stream.current?.getTracks().forEach((x) => x.stop()); }, []);

  // drag to draw the interpreter box
  const drag = useRef<{ x: number; y: number } | null>(null);
  function pos(e: React.PointerEvent) { const r = wrap.current!.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; }
  (window as any).__CHECK = { ticks: live.ticks, state: live.state, status: live.status, error: live.error || err, segments: live.segments(), saidLines: live.said(), events: live.events() };
  useEffect(() => { if (isRed(live.state)) navigator.vibrate?.([300, 120, 300]); }, [live.state]);
  const running = live.status === "live" || live.status === "connecting" || live.status === "waiting";
  const first = firstRed(live.ticks);
  const canShare = typeof navigator !== "undefined" && !!(navigator.mediaDevices as any)?.getDisplayMedia;

  return (
    <Shell active="/check">
      <section className="pt-4 pb-5 sm:pt-8">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Check a broadcast.</h1>
        <p className="mt-3 max-w-2xl text-lg text-mute">Pick where the briefing is playing and draw a box around the interpreter. Conveyed hears the official and reads the signing, both with Sign-Speak. Conveyed keeps no video or sound. Sign-Speak receives both, and <a className="underline" href="https://sign-speak.com/legal/customer" target="_blank" rel="noreferrer">its terms</a> let it use what it receives to improve its AI.</p>
        <p className="mt-2 text-[15px] text-[#4b4f55]">Works best in Chrome or Edge on a computer.</p>
      </section>
      <div className="mb-3 flex flex-wrap gap-3">
        {canShare && <button onClick={useTab} disabled={running} className="rounded-full bg-ink px-5 py-2.5 font-semibold text-white disabled:opacity-40">Share a tab</button>}
        <button onClick={useCamera} disabled={running} className={"rounded-full px-5 py-2.5 font-semibold disabled:opacity-40 " + (canShare ? "bg-white shadow-sm" : "bg-ink text-white")}>Use my camera</button>
        <label className={"rounded-full bg-white px-5 py-2.5 font-semibold shadow-sm " + (running ? "opacity-40" : "cursor-pointer")}>
          Open a video file<input type="file" accept="video/*" className="hidden" disabled={running} onChange={(e) => e.target.files?.[0] && useFile(e.target.files[0])} />
        </label>
      </div>
      <p className="mb-3 text-[15px] text-[#4b4f55]">Nothing on? Try the live check on a sample: <button disabled={running} onClick={() => useSample("right", { x: 0.559, y: 0.193, w: 0.4125, h: 0.6 })} className="font-semibold text-ink underline decoration-2 underline-offset-4">an order signed right</button> or <button disabled={running} onClick={() => useSample("time", { x: 0.559, y: 0.193, w: 0.4125, h: 0.6 })} className="font-semibold text-ink underline decoration-2 underline-offset-4">the same order with one wrong time</button>. The box is already drawn. Press Start checking.</p>
      <div ref={wrap} className="relative touch-none select-none overflow-hidden rounded-3xl bg-black shadow-lg"
        onPointerDown={(e) => { if (src === "none" || running) return; drag.current = pos(e); }}
        onPointerMove={(e) => { if (!drag.current) return; const p = pos(e), a = drag.current; setBox({ x: Math.min(a.x, p.x), y: Math.min(a.y, p.y), w: Math.max(0.05, Math.abs(p.x - a.x)), h: Math.max(0.05, Math.abs(p.y - a.y)) }); }}
        onPointerUp={() => (drag.current = null)}>
        <video ref={v} playsInline className="block aspect-video w-full bg-[#1d2733] object-contain" />
        {src === "none" && (
          <ol className="absolute inset-0 grid content-center gap-2 overflow-y-auto p-3 text-white sm:grid-cols-3 sm:gap-6 sm:p-10">
            {[["1", "Pick the briefing", "A browser tab with its sound, a camera picture, or a video file."], ["2", "Draw a box", "around the interpreter on the picture."], ["3", "Watch the box", "Green: no problem found. Red: you get the official's words."]].map(([n, h, d]) => (
              <li key={n} className="rounded-2xl bg-white/10 p-2 sm:p-4"><div className="text-lg font-bold sm:text-3xl">{n} <span className="sm:hidden">{h}</span></div><div className="mt-1 hidden text-lg font-semibold sm:block">{h}</div><div className="mt-1 hidden text-[15px] text-white/75 sm:block">{d}</div></li>
            ))}
          </ol>)}
        {src !== "none" && <div className="pointer-events-none absolute rounded-lg border-[3px]" style={{ left: box.x * 100 + "%", top: box.y * 100 + "%", width: box.w * 100 + "%", height: box.h * 100 + "%", borderColor: isRed(live.state) ? "#C8102E" : live.state === "ok" ? "#0F7B45" : "#FFD34D" }} />}
        {src !== "none" && <div className="absolute left-3 top-3 sm:left-5 sm:top-5"><StatePill state={live.state} idleLabel="Box the interpreter, then Start" /></div>}
      </div>
      {src !== "none" && !running && live.status !== "ended" && <p className="mt-2 text-sm text-mute">Drag on the picture to draw the box around the interpreter.</p>}
      {first && <div className="mt-4"><RealMessage state={first.state} tick={first.tick} /></div>}
      <div className="mt-4 space-y-4 empty:hidden"><DetailNotes ticks={live.ticks} /></div>
      <div className="mt-3"><Strip ticks={live.ticks} length={Math.max(60, (live.ticks.slice(-1)[0]?.t || 0) + 10)} /></div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {!running ? <button disabled={src === "none"} onClick={start} className="rounded-full bg-ink px-6 py-3 font-semibold text-white disabled:bg-[#6B6B6B]">Start checking</button>
          : <button onClick={stop} className="rounded-full bg-white px-6 py-3 font-semibold shadow-sm">Stop</button>}
        <span className="text-sm text-mute">{live.status === "connecting" ? "Connecting to Sign-Speak…" : live.status === "waiting" ? "Waiting for a live slot…" : live.status === "live" ? "Live · up to 3 minutes per check" : ""}</span>
      </div>
      {(err || live.error) && <p className="mt-3 rounded-xl bg-white p-4 text-bad">{err || live.error}</p>}
      <div className="mt-4"><Columns said={live.saidNow} signed={live.signedNow} last={live.ticks.filter((k) => k.score !== null).slice(-1)[0]} /></div>
      {first && <div className="mt-4"><Report tick={first.tick} state={first.state} where="the briefing I was watching" /></div>}
    </Shell>
  );
}
