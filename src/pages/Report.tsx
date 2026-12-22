import { useState } from "react";
import type { State, Tick } from "../lib/meter";
import { AslReport } from "./AslReport";
import { realWords } from "./RealMessage";

const mmss = (s: number) => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
const HEAD: Partial<Record<State, string>> = { alarm: "The signing did not match the official's message", nosign: "The official spoke and nobody was signing", reversal: "The signing said the opposite of the official", detail: "A detail in the signing does not match the official" };

export function reportText(tick: Tick, state: State, where: string, real?: string) {
  const d = (tick.details || []).filter((x) => x.look === "confirmed");
  return `${HEAD[state] || HEAD.alarm}: ${where}, ${mmss(tick.a)} to ${mmss(tick.b)}.
The official said: ${real || realWords(state, tick)}
The signing, read by Sign-Speak IRIS 5: ${tick.signed || "(nothing signed)"}${d.length ? "\nDetail: " + d.map((x) => `said "${x.said}", signed "${x.signed}"`).join("; ") : ""}
Please have a fluent signer check the recording at this time, repeat the message with a qualified interpreter, and tell Deaf viewers what was missed.
Automatic sign reading makes mistakes. This report says where to look.`;
}

export function Report({ tick, state, where, real }: { tick: Tick; state: State; where: string; real?: string }) {
  const [copied, setCopied] = useState(false);
  const text = reportText(tick, state, where, real);
  return (
    <details className="group rounded-2xl bg-white p-5 shadow-sm" open>
      <summary className="cursor-pointer text-xl font-bold">Your report is written</summary>
      <p className="mt-2 whitespace-pre-line text-[15px] leading-snug">{text}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={"mailto:?subject=" + encodeURIComponent("Signing and speech do not match: " + where) + "&body=" + encodeURIComponent(text)} className="rounded-full bg-ink px-4 py-2 text-[15px] font-semibold text-white">Email it</a>
        <button onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="rounded-full bg-paper px-4 py-2 text-[15px] font-semibold">{copied ? "Copied" : "Copy it"}</button>
      </div>
      <p className="mt-2 text-sm text-mute">It opens in your own mail. Add the address of the office that held the briefing.</p>
      <AslReport evidence={text} />
    </details>
  );
}
