import { useEffect, useRef, useState } from "react";
import { SignSpeakCall, startSession } from "../lib/realtime";

// A Deaf viewer adds their own report in ASL: front camera -> Sign-Speak IRIS 5 -> English they can edit.
export function AslReport({ evidence, autoOpen = false }: { evidence: string; autoOpen?: boolean }) {
  const [open, setOpen] = useState(autoOpen);
  const [phase, setPhase] = useState<"idle" | "camera" | "connecting" | "signing" | "reading" | "done" | "error">("idle");
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);
  const vid = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const call = useRef<SignSpeakCall | null>(null);
  const timer = useRef<number>(0);
  useEffect(() => () => { stream.current?.getTracks().forEach((t) => t.stop()); call.current?.close(); clearTimeout(timer.current); }, []);
  useEffect(() => { if (vid.current && stream.current && vid.current.srcObject !== stream.current) vid.current.srcObject = stream.current; }, [phase]);
  async function cam() {
    setErr(""); setOpen(true);
    try { const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } }, audio: false }); stream.current = s; setPhase("camera"); }
    catch { setErr("The camera could not be opened. Allow it for this site, or type your report below."); setPhase("error"); }
  }
  async function start() {
    if (!stream.current) return; setPhase("connecting"); setErr("");
    try {
      const info = await startSession(false); const c = new SignSpeakCall(); call.current = c;
      c.onEvent = (e) => {
        if (e.type === "session.admitted") { c.send({ type: "slr.start" }); setPhase("signing"); timer.current = window.setTimeout(() => stop(), 45000); }
        if (e.type === "slr.transcript.delta") setText(e.text || "");
        if (e.type === "slr.transcript.done") { setText((e.text || "").trim()); setPhase("done"); c.close(); call.current = null; }
        if (e.type === "error" && e.fatal) { setErr(e.message || "Sign-Speak ended the session"); setPhase("error"); }
      };
      await c.open(info, stream.current.getVideoTracks()[0], null);
    } catch (e: any) { setErr(String(e?.message || e)); setPhase("error"); }
  }
  function stop() { clearTimeout(timer.current); if (call.current) { call.current.send({ type: "slr.stop" }); setPhase("reading"); } }
  const full = (text.trim() ? "From a Deaf viewer (signed in ASL, read by Sign-Speak IRIS 5): " + text.trim() + "\n\n" : "") + evidence;
  if (open && phase === "idle") return <div><button onClick={cam} className="rounded-full bg-ink px-5 py-3 text-base font-semibold text-white">Turn on camera and sign your report</button><p className="mt-2 text-sm text-mute">Your video goes to Sign-Speak to be read, and <a className="underline" href="https://sign-speak.com/legal/customer" target="_blank" rel="noreferrer">its terms</a> let it use what it receives to improve its AI. Conveyed keeps no video. Or <button className="underline" onClick={() => setPhase("done")}>type your report</button>.</p></div>;
  if (!open) return <button onClick={cam} className="mt-3 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">Add your report in ASL</button>;
  return (
    <div className="mt-4 rounded-xl bg-paper p-4">
      <div className="text-base font-semibold">Your report, in ASL</div>
      <p className="mt-1 text-[15px] text-[#555]">Sign what you saw. IRIS 5 turns it into English you can check and edit, and Conveyed adds it to the report. Conveyed keeps no video. Your video goes to Sign-Speak to be read, and <a className="underline" href="https://sign-speak.com/legal/customer" target="_blank" rel="noreferrer">its terms</a> let it use what it receives to improve its AI. You can type instead.</p>
      {(phase === "camera" || phase === "connecting" || phase === "signing") && <video ref={vid} autoPlay muted playsInline className="mt-3 aspect-[4/3] w-full max-w-sm -scale-x-100 rounded-xl bg-black object-cover" />}
      <div className="mt-3 flex flex-wrap gap-2">
        {phase === "camera" && <button onClick={start} className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white">Start signing</button>}
        {phase === "connecting" && <span className="text-sm text-mute">Connecting to Sign-Speak…</span>}
        {phase === "signing" && <button onClick={stop} className="rounded-full bg-bad px-4 py-2 text-sm font-semibold text-white">I'm done</button>}
        {phase === "reading" && <span className="text-sm text-mute">Reading your signing…</span>}
      </div>
      {err && <p className="mt-2 text-sm text-bad">{err}</p>}
      <label className="mt-3 block text-sm font-semibold" htmlFor="aslrep">Your words (edit if needed)</label>
      <textarea id="aslrep" value={text} onChange={(e) => setText(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-line bg-white p-3 text-base" placeholder={phase === "signing" ? "…" : "Or type here"} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button onClick={() => { navigator.clipboard?.writeText(full); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="rounded-full bg-bad px-4 py-2 text-sm font-semibold text-white">{copied ? "Copied" : "Copy full report"}</button>
        <a href={"mailto:?subject=" + encodeURIComponent("Interpreter report") + "&body=" + encodeURIComponent(full)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold shadow-sm">Email it</a>
        {"share" in navigator && <button onClick={() => (navigator as any).share({ title: "Interpreter report", text: full }).catch(() => {})} className="rounded-full bg-white px-4 py-2 text-sm font-semibold shadow-sm">Share</button>}
      </div>
    </div>
  );
}
