import { useCallback, useEffect, useRef, useState } from "react";
import { saidToo, swapped } from "./values";
import { SignSpeakCall, startSession } from "./realtime";
import { Detail, Line, RULE, SignedLog, Tick, lookAgain, saidIn, sameDetail, scoreWindow, signedIn, stateOf, windowOf } from "./meter";

export type LiveStatus = "off" | "connecting" | "waiting" | "live" | "ended" | "error";

// Runs one live check: a video track (the interpreter) goes to IRIS 5; speech comes either from a
// fixed timed script (the demo briefing) or from Sign-Speak speech recognition on an audio track.
// interim: show IRIS's half-finished readings while someone signs to their own camera. A broadcast check shows finished 10 s windows only.
export function useLive(opts: { clock: () => number; script?: Line[]; interim?: boolean }) {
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
  const silent = useRef("");   // the last window that was closed without an answer
  // the last few 10 s windows as small video clips, kept in memory only, for a second look at a wrong detail
  const clips = useRef<Map<number, Promise<Blob>>>(new Map());
  const rec = useRef<{ a: number; r: MediaRecorder } | null>(null);
  // the official has been silent for 10 s: a signer at rest makes the reader invent words, so the page keeps the last reading (checks are unchanged)
  const quiet = useRef(false);
  const looked = useRef<Detail[]>([]);
  const track = useRef<MediaStreamTrack | null>(null);
  function recordWindow(a: number) {
    if (rec.current && rec.current.r.state !== "inactive") rec.current.r.stop();
    rec.current = null;
    if (!track.current || typeof MediaRecorder === "undefined") return;
    try {
      const type = ["video/webm;codecs=vp8", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(new MediaStream([track.current]), { mimeType: type, videoBitsPerSecond: 1_500_000 });
      const parts: Blob[] = [];
      clips.current.set(a, new Promise((res) => { r.ondataavailable = (e) => parts.push(e.data); r.onstop = () => res(new Blob(parts, { type: (type || "video/webm").split(";")[0] })); }));
      for (const k of [...clips.current.keys()].sort((x, y) => x - y).slice(0, -6)) clips.current.delete(k);
      r.start(); rec.current = { a, r };
    } catch { rec.current = null; }
  }
  // every new difference gets one second look; the answer is written into all checks that list it
  async function secondLooks(said: string, details: Detail[], blk: { start: number; text: string }[]) {
    for (const d of details) {
      if (!swapped(d.said, d.signed) || saidToo(said, d.said, d.signed)) continue;   // only a swapped number, time, date or zone is worth a second look
      const seen = looked.current.find((x) => sameDetail(x, d));
      if (seen) continue;
      const w = blk[windowOf(d, blk.map((x) => x.text))];
      const mine: Detail = { ...d, look: "pending", a: w.start, b: w.start + RULE.window };
      looked.current.push(mine); mark();
      const clip = await clips.current.get(w.start);
      const r = clip && clip.size > 2000 ? await lookAgain(d, clip) : null;
      mine.look = r?.verdict || "unsure"; mine.reading = r?.reading; mine.at = clockRef.current(); mark();
    }
  }
  const mark = () => setTicks((ks) => ks.map((k) => ({ ...k, details: (k.details || []).map((d) => ({ ...d, ...(looked.current.find((x) => sameDetail(x, d)) || {}) })) })));
  const stopAt = useRef<number>(0);
  const clockRef = useRef(opts.clock); clockRef.current = opts.clock;
  const scriptRef = useRef(opts.script); scriptRef.current = opts.script;

  const saidLines = () => scriptRef.current || [...asr.current.values()].sort((a, b) => a.start - b.start);

  const stop = useCallback(async () => {
    clearInterval(timer.current);
    if (rec.current && rec.current.r.state !== "inactive") rec.current.r.stop();
    const c = call.current; call.current = null;
    if (c) { c.send({ type: "slr.stop" }); setTimeout(() => c.close(), 2500); }
    setStatus((s) => (s === "error" ? s : "ended"));
  }, []);

  const start = useCallback(async (video: MediaStreamTrack, audio?: MediaStreamTrack | null, onAdmitted?: () => void) => {
    evlog.current = []; quiet.current = false; pending.current = []; silent.current = ""; clips.current = new Map(); looked.current = []; track.current = video; setError(""); setTicks([]); setSignedNow(""); setSaidNow(""); log.current = new SignedLog(); asr.current = new Map();
    setStatus("connecting");
    try {
      const info = await startSession(!!audio);
      const c = new SignSpeakCall(); call.current = c;
      // one 10 s window is finished: open the next utterance at once, then score the last 30 s
      const windowDone = (text: string) => {
        // replay the frames signed while the last window was finishing
        const gap = (performance.now() - stoppedAt.current) / 1000;
        c.send({ type: "slr.start", preroll_frames: Math.min(150, Math.round(gap * 30) + 3) });
        const w = pending.current.shift()!;
        if (!quiet.current) setSignedNow(text);
        const signedW = text.trim(), seenAt = clockRef.current();
        log.current.segs.set(String(w.a), { start: w.a, end: w.b, text: signedW, final: true, seen: seenAt });
        const wins = log.current.list().filter((s) => s.end <= w.b + 0.01);
        if (wins.length < RULE.block) return;
        const blk = wins.slice(-RULE.block), a = blk[0].start, b = w.b;
        const said = saidIn(saidLines(), a, b), winSigned = blk.map((s) => s.text), signed = winSigned.join(" ").trim();
        scoreWindow(said, signed).then((r) => {
          setTicks((k) => [...k, { t: b, at: clockRef.current(), a, b, score: r.score, reason: r.reason, contradiction: r.contradiction, details: r.details, said, signed, winSigned }].sort((x, y) => x.b - y.b));
          // a wrong value only matters when the signing is otherwise on the message
          if ((r.score ?? 0) >= RULE.okAt && r.details?.length) secondLooks(said, r.details, blk); else mark();
        });
      };
      c.onEvent = (e) => {
        evlog.current.push({ type: e.type, at: clockRef.current(), text: e.text, state: e.state, segments: e.segments, code: e.code || e.error?.code, message: e.message || e.error?.message });
        if (e.type === "session.waiting") setStatus("waiting");
        if (e.type === "session.admitted") {
          setStatus("live"); c.send({ type: "slr.start" }); asrT0.current = clockRef.current(); log.current.t0 = clockRef.current(); nextWin.current = Math.floor(clockRef.current() / RULE.window) * RULE.window; recordWindow(nextWin.current);
          stopAt.current = performance.now() + (info.max_seconds || 180) * 1000;
          onAdmitted?.();
        }
        if (e.type === "slr.transcript.delta" && opts.interim !== false && !quiet.current) setSignedNow(e.text || "");
        if (e.type === "slr.transcript.done") {
          const late = silent.current && log.current.segs.get(silent.current);
          if (late && !pending.current.length) { late.text = (e.text || "").trim(); silent.current = ""; }   // it came after all: the next checks use it
          else if (pending.current.length) { silent.current = ""; windowDone(e.text || ""); }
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
        // with nobody in the picture IRIS can stay silent after slr.stop: after 9 s that window counts as "no signing", so an old green never stays up
        // (answers for real signing took 3.7 s in the middle and 8.3 s at most in our recorded runs)
        if (pending.current.length && performance.now() - stoppedAt.current > 9000) { evlog.current.push({ type: "window.silent", at: clockRef.current() }); silent.current = String(pending.current[0].a); windowDone(""); }
        const t = clockRef.current();
        const heard = saidIn(saidLines(), t - 4, t);   // the last 10 s of speech
        setSaidNow(heard); quiet.current = !heard && saidLines().some((l) => l.end < t);
        const a = nextWin.current, b = a + RULE.window;
        if (t < b) return;
        // close this window's utterance and open the next one at once
        nextWin.current = b;
        pending.current.push({ a, b }); recordWindow(b);
        stoppedAt.current = performance.now();
        c.send({ type: "slr.stop" });
      }, 100);
    } catch (e: any) {
      setError(String(e?.message || e)); setStatus("error"); call.current?.close(); call.current = null;
    }
  }, [stop]);

  useEffect(() => () => { clearInterval(timer.current); call.current?.close(); }, []);
  const st0 = stateOf(ticks);
  return { status, error, ticks, state: st0 === "idle" && (status === "live" || status === "waiting" || status === "connecting") ? "listening" as const : st0, signedNow, saidNow, start, stop, segments: () => log.current.list(), said: () => saidLines(), events: () => evlog.current };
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
