import { useCallback, useEffect, useRef, useState } from "react";
import { SignSpeakCall, startSession } from "./realtime";
import { Line, RULE, SignedLog, Tick, saidIn, scoreWindow, signedIn, stateOf } from "./meter";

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
  const nextWin = useRef(0);
  const evlog = useRef<any[]>([]);
  const pending = useRef<{ a: number; b: number }[]>([]);
  const stoppedAt = useRef(0);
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
    evlog.current = []; pending.current = []; setError(""); setTicks([]); setSignedNow(""); setSaidNow(""); log.current = new SignedLog(); asr.current = new Map();
    setStatus("connecting");
    try {
      const info = await startSession(!!audio);
      const c = new SignSpeakCall(); call.current = c;
      c.onEvent = (e) => {
        evlog.current.push({ type: e.type, at: clockRef.current(), text: e.text, state: e.state, segments: e.segments });
        if (e.type === "session.waiting") setStatus("waiting");
        if (e.type === "session.admitted") {
          setStatus("live"); c.send({ type: "slr.start" }); asrT0.current = clockRef.current(); log.current.t0 = clockRef.current(); nextWin.current = Math.floor(clockRef.current() / RULE.window) * RULE.window;
          stopAt.current = performance.now() + (info.max_seconds || 180) * 1000;
          onAdmitted?.();
        }
        if (e.type === "slr.transcript.delta") setSignedNow(e.text || "");
        if (e.type === "slr.transcript.done") {
          // reopen at once, replaying the frames signed while the last window was finishing
          const gap = (performance.now() - stoppedAt.current) / 1000;
          c.send({ type: "slr.start", preroll_frames: Math.min(150, Math.round(gap * 30) + 3) });
          const w = pending.current.shift();
          setSignedNow(e.text || "");
          if (w) {
            const signedW = (e.text || "").trim();
            const seenAt = clockRef.current();
            log.current.segs.set(String(w.a), { start: w.a, end: w.b, text: signedW, final: true, seen: seenAt });
            const wins = log.current.list().filter((s) => s.end <= w.b + 0.01);
            if (wins.length >= RULE.block) {
              const blk = wins.slice(-RULE.block);
              const a = blk[0].start, b = w.b;
              const said = saidIn(saidLines(), a, b);
              const signed = blk.map((s) => s.text).join(" ").trim();
              const winSigned = blk.map((s) => s.text);
              scoreWindow(said, signed).then((r) => setTicks((k) => [...k, { t: b, at: clockRef.current(), a, b, score: r.score, reason: r.reason, contradiction: r.contradiction, details: r.details, said, signed, winSigned }].sort((x, y) => x.b - y.b)));
            }
          }
        }
        if (e.type === "asr.transcript.delta") {
          const segs = e.segments || [];
          const st = segs.length ? Math.min(...segs.map((s: any) => s.start)) : clockRef.current() - asrT0.current;
          const en = segs.length ? Math.max(...segs.map((s: any) => s.end)) : clockRef.current() - asrT0.current;
          asr.current.set("tentative", { start: asrT0.current + st, end: asrT0.current + en, text: e.text || "" });
        }
        if (e.type === "asr.transcript.done") {
          asr.current.delete("tentative");
          for (const s of e.segments || []) asr.current.set((e.item_id || "") + ":" + (s.id || s.start), { start: asrT0.current + s.start, end: asrT0.current + s.end, text: s.text });
        }
        if (e.type === "error" && e.fatal) { setError(e.message || e.error?.message || "Sign-Speak ended the session"); }
        if (e.type === "session.ended") { setStatus("ended"); clearInterval(timer.current); }
      };
      await c.open(info, video, audio);
      timer.current = window.setInterval(() => {
        if (performance.now() > stopAt.current && stopAt.current) { stop(); return; }
        const t = clockRef.current();
        setSaidNow(saidIn(saidLines(), t - 4, t));
        const a = nextWin.current, b = a + RULE.window;
        if (t < b) return;
        // close this window's utterance and open the next one at once
        nextWin.current = b;
        pending.current.push({ a, b });
        stoppedAt.current = performance.now();
        c.send({ type: "slr.stop" });
      }, 100);
    } catch (e: any) {
      setError(String(e?.message || e)); setStatus("error"); call.current?.close(); call.current = null;
    }
  }, [stop]);

  useEffect(() => () => { clearInterval(timer.current); call.current?.close(); }, []);
  const st0 = stateOf(ticks);
  return { status, error, ticks, state: st0 === "idle" && (status === "live" || status === "waiting" || status === "connecting") ? "listening" as const : st0, signedNow, saidNow, start, stop, segments: () => log.current.list(), events: () => evlog.current };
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
