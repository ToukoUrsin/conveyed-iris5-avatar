import { useEffect, useState } from "react";
import type { State, Tick } from "../lib/meter";
import { judgeCode } from "../lib/realtime";
import { swapped, values } from "../lib/values";

const sentences = (s: string) => (s || "").split(/(?<=[.!?])\s+(?=[A-Z0-9“"])/).filter(Boolean);
export const lastSentences = (s: string, max = 180) => {
  const p = sentences(s); let out = "";
  for (let i = p.length - 1; i >= 0; i--) { const t = p[i] + (out ? " " + out : ""); if (t.length > max) break; out = t; }
  return out || (s || "").slice(-max);
};
/** What to show on red: for a wrong detail, only the official's sentence with that number or time; otherwise the last things said. */
export function realWords(state: State, tick: Tick) {
  const d = state === "detail" ? (tick.details || []).find((x) => x.look === "confirmed") : undefined, s = d && swapped(d.said, d.signed);
  const hit = s && sentences(tick.said).find((x) => { const v = values(x); return s.said.every((y) => v.has(y)); });
  return hit && hit.length <= 260 ? hit : lastSentences(tick.said);
}
const TITLE: Partial<Record<State, string>> = {
  alarm: "The signing is not the official's message.", nosign: "The official is talking and nobody is signing.",
  reversal: "The signing says the opposite of the official.", detail: "One detail does not match what the official said.",
};

// For the Deaf viewer: what the official really said, in English and in ASL, the moment the interpreter cannot be trusted.
// A recorded run has its ASL clip ready; a live check asks Sign-Speak's avatar to sign the official's own words.
export function RealMessage({ state, tick, clip }: { state: State; tick: Tick; clip?: { text: string; video: string } }) {
  const text = clip?.text || realWords(state, tick);
  const [url, setUrl] = useState(clip?.video || ""); const [busy, setBusy] = useState(false); const [err, setErr] = useState("");
  useEffect(() => { setUrl(clip?.video || ""); setErr(""); }, [clip?.video, text]);
  async function sign() {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/asl", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, judge: judgeCode() }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error); setUrl(j.url);
    } catch (e: any) { setErr(e?.message || "The ASL could not be made. The English is here."); }
    setBusy(false);
  }
  return (
    <section role="alert" className="overflow-hidden rounded-3xl bg-bad text-white shadow-lg">
      <p className="px-5 pt-4 text-lg font-semibold sm:px-6">{TITLE[state] || TITLE.alarm}</p>
      <div className={"grid items-start gap-4 p-5 pt-3 sm:p-6 sm:pt-3 " + (url ? "sm:grid-cols-[minmax(0,1fr)_minmax(0,200px)] lg:grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,200px)]" : "")}>
        <div>
          <h2 className="text-base font-semibold text-white/85">What was really said</h2>
          <p className={"mt-1 font-bold leading-tight " + (text.length > 110 ? "text-xl sm:text-[21px]" : "text-2xl sm:text-[28px]")}>{text}</p>
          {!url && <button onClick={sign} disabled={busy} className="mt-4 rounded-full bg-white px-5 py-2.5 text-base font-semibold text-bad disabled:opacity-70">{busy ? "Signing it, about 15 seconds" : "Show it in ASL"}</button>}
          {err && <p className="mt-2 text-base">{err}</p>}
        </div>
        {url && <figure className="overflow-hidden rounded-2xl bg-paper text-ink lg:flex lg:items-center xl:block"><video src={url} autoPlay loop muted playsInline controls className="block aspect-square w-full object-cover lg:w-[190px] xl:w-full" aria-label="The official's words in ASL" /><figcaption className="px-3 py-1.5 text-sm">In ASL, by Sign-Speak's avatar. Not checked by a fluent signer.</figcaption></figure>}
      </div>
    </section>
  );
}
