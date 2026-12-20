import { useState } from "react";
import type { Tick } from "../lib/meter";

export function reportText(tick: Tick, where: string) {
  const mm = Math.floor(tick.t / 60), ss = Math.floor(tick.t % 60).toString().padStart(2, "0");
  return `Interpreter not conveying the message — ${where}, at ${mm}:${ss} into the briefing.
SAID: ${tick.said}
SIGNED (read by Sign-Speak IRIS 5): ${tick.signed || "(nothing signed)"}
Meaning match: ${tick.score === null ? "n/a" : Math.round(tick.score)}/100. ${tick.reason}
Automatic reading is imperfect; please have a fluent signer review the clip at this time.`;
}

export function Report({ tick, where }: { tick: Tick; where: string }) {
  const [copied, setCopied] = useState(false);
  const text = reportText(tick, where);
  return (
    <div className="rounded-2xl border-2 border-bad bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-base font-semibold text-bad">Report for the broadcast desk</div>
        <button onClick={() => { navigator.clipboard?.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="rounded-full bg-bad px-4 py-2 text-sm font-semibold text-white">{copied ? "Copied" : "Copy report"}</button>
      </div>
      <dl className="mt-3 grid gap-3 text-base sm:grid-cols-2">
        <div><dt className="text-xs font-semibold uppercase tracking-[0.14em] text-mute">Said</dt><dd>{tick.said}</dd></div>
        <div><dt className="text-xs font-semibold uppercase tracking-[0.14em] text-mute">Signed</dt><dd>{tick.signed || "(nothing signed)"}</dd></div>
      </dl>
      <p className="mt-3 text-sm text-mute">A person reviews every report. Conveyed points at the moment; a fluent signer decides.</p>
    </div>
  );
}
