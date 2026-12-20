import { useCallback, useEffect, useRef, useState } from "react";
import { SignSpeakCall, startSession } from "./realtime";
import { Line, RULE, SignedLog, Tick, saidText, scoreWindow, signedText, stateOf } from "./meter";

export type LiveStatus = "off" | "connecting" | "waiting" | "live" | "ended" | "error";

// Runs one live check: a video track (the interpreter) goes to IRIS 5; speech comes either from a
// fixed timed script (the demo briefing) or from Sign-Speak speech recognition on an audio track.
export function useLive(opts: { clock: () => number; script?: Line[] }) {
  const [status, setStatus] = useState<LiveStatus>("off");
  const [error, setError] = useState("");
  const [ticks, setTicks] = useState<Tick[]>([]);
  const [signedNow, setSignedNow] = useState("");
  const [saidNow, setSaidNow] = useState("");
  const call = useRef<SignSpeakCall | null>(null);
  const log = useRef(new SignedLog());
  const asr = useRef<Map<string, Line>>(new Map());
  const asrT0 = useRef(0);
  const timer = useRef<number>(0);
  const stopAt = useRef<number>(0);
  const clockRef = useRef(opts.clock); clockRef.current = opts.clock;
  const scriptRef = useRef(opts.script); scriptRef.current = opts.script;

  const saidLines = () => scriptRef.current || [...asr.current.values()].sort((a, b) => a.start - b.start);

  const stop = useCallback(async () => {
    clearInterval(timer.current);
    const c = call.current; call.current = null;
    if (c) { c.send({ type: "slr.stop" }); setTimeout(() => c.close(), 2500); }
    setStatus((s) => (s === "error" ? s : "ended"));
  }, []);

  const start = useCallback(async (video: MediaStreamTrack, audio?: MediaStreamTrack | null, onAdmitted?: () => void) => {
    setError(""); setTicks([]); setSignedNow(""); setSaidNow(""); log.current = new SignedLog(); asr.current = new Map();
    setStatus("connecting");
    try {
      const info = await startSession(!!audio);
      const c = new SignSpeakCall(); call.current = c;
      c.onEvent = (e) => {
        if (e.type === "session.waiting") setStatus("waiting");
        if (e.type === "session.admitted") {
          setStatus("live"); c.send({ type: "slr.start" }); asrT0.current = clockRef.current();
          stopAt.current = performance.now() + (info.max_seconds || 180) * 1000;
          onAdmitted?.();
        }
        if (e.type.startsWith("slr.transcript")) { log.current.onEvent(e, clockRef.current()); setSignedNow(e.text || ""); }
        if (e.type === "asr.transcript.delta" || e.type === "asr.transcript.done") {
          for (const s of e.segments || []) asr.current.set(s.id || String(s.start), { start: asrT0.current + s.start, end: asrT0.current + s.end, text: s.text });
        }
        if (e.type === "error" && e.fatal) { setError(e.message || e.error?.message || "Sign-Speak ended the session"); }
        if (e.type === "session.ended") { setStatus("ended"); clearInterval(timer.current); }
      };
      await c.open(info, video, audio);
      timer.current = window.setInterval(async () => {
        if (performance.now() > stopAt.current && stopAt.current) { stop(); return; }
        const t = clockRef.current();
        const said = saidText(saidLines(), t);
        const signed = signedText(log.current.list(t), t);
        setSaidNow(said);
        const r = await scoreWindow(said, signed);
        setTicks((k) => [...k, { t, score: r.score, reason: r.reason, said, signed }]);
      }, RULE.tickEvery * 1000);
    } catch (e: any) {
      setError(String(e?.message || e)); setStatus("error"); call.current?.close(); call.current = null;
    }
  }, [stop]);

  useEffect(() => () => { clearInterval(timer.current); call.current?.close(); }, []);
  return { status, error, ticks, state: stateOf(ticks), signedNow, saidNow, start, stop };
}

// Crops a region of a playing <video> into a 640x480 track for IRIS.
export function cropTrack(video: HTMLVideoElement, box: () => { x: number; y: number; w: number; h: number }) {
  const cv = document.createElement("canvas"); cv.width = 640; cv.height = 480;
  const g = cv.getContext("2d")!;
  let on = true;
  const draw = () => {
    if (!on) return;
    const b = box(); const vw = video.videoWidth, vh = video.videoHeight;
    if (vw && vh) {
      g.fillStyle = "#000"; g.fillRect(0, 0, 640, 480);
      const sx = b.x * vw, sy = b.y * vh, sw = b.w * vw, sh = b.h * vh;
      const s = Math.min(640 / sw, 480 / sh); const dw = sw * s, dh = sh * s;
      g.drawImage(video, sx, sy, sw, sh, (640 - dw) / 2, (480 - dh) / 2, dw, dh);
    }
    requestAnimationFrame(draw);
  };
  draw();
  const track = cv.captureStream(30).getVideoTracks()[0];
  return { track, stop: () => { on = false; track.stop(); } };
}
