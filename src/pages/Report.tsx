import { useState } from "react";
import type { Tick } from "../lib/meter";
import { AslReport } from "./AslReport";

const mmss = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const lastSentence = (s: string) => { const p = s.split(/(?<=[.!?])\s+/).filter(Boolean); return p.slice(-2).join(" "); };

export function reportText(tick: Tick, where: string) {
  return `${tick.contradiction ? "The signing may say the opposite of the speaker" : "Interpreter not conveying the message"}: ${where}, ${mmss(tick.a)}-${mmss(tick.b)} into the briefing.
Speaker said: ${lastSentence(tick.said)}
Signing read by Sign-Speak IRIS 5: ${tick.signed || "(nothing signed)"}
Meaning match: ${tick.score === null ? "n/a" : Math.round(tick.score)}/100 for the last 30 seconds. ${tick.reason || ""}${(tick.details || []).length ? "\nDetails to check: " + (tick.details || []).map((d) => `said "${d.said}", signed "${d.signed}"`).join("; ") : ""}
Automatic sign reading makes mistakes. Please have a fluent signer review the broadcast at this time.`;
}

export function Report({ tick, where }: { tick: Tick; where: string }) {
  const [copied, setCopied] = useState(false);
  const text = reportText(tick, where);
  return (
    <div className="rounded-2xl border-2 border-bad bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xl font-bold text-bad">{tick.contradiction ? "The signing may say the opposite" : "Report"} · {mmss(tick.a)}-{mmss(tick.b)}</div>
        <div className="flex gap-2"><a href={"mailto:?subject=" + encodeURIComponent("Interpreter check: " + where) + "&body=" + encodeURIComponent(text)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-bad ring-2 ring-bad">Email it</a><button onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="rounded-full bg-bad px-4 py-2 text-sm font-semibold text-white">{copied ? "Copied" : "Copy report"}</button></div>
      </div>
      <dl className="mt-3 space-y-2 text-base">
        <div><dt className="inline font-semibold">Said: </dt><dd className="inline">{lastSentence(tick.said)}</dd></div>
        <div><dt className="inline font-semibold">Signed: </dt><dd className="inline">{tick.signed || "(nothing signed)"}</dd></div>
      </dl>
      {tick.reason && <p className="mt-2 text-base"><span className="font-semibold">Why: </span>{tick.reason}</p>}
      <p className="mt-3 text-[15px] text-[#555]">For the broadcast desk. The times say where to look, so a fluent signer can check it before anyone acts.</p>
      <AslReport evidence={text} />
    </div>
  );
}
