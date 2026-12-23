import { useEffect, useState } from "react";
import { Shell } from "../ui";

const STEPS: [string, string][] = [
  ["Read the signing", "The interpreter's part of the picture goes to Sign-Speak IRIS 5 over a live WebRTC call. Every 10 seconds is one stretch of signing, and its English comes back about 2 seconds later."],
  ["Hear the official", "The briefing's sound goes to Sign-Speak speech recognition in the same call."],
  ["Compare the meaning", "Every 10 seconds, the last 30 seconds of signing are compared with what was said, for the message and not the words. Interpreters restructure English, and that is fine. The page asks one thing: do the signing and the English say the same?"],
  ["Look again at details", "If the signing gives another number, time, date or zone, IRIS 5 Gaze, a larger model, reads those 10 seconds again on its own. Until it answers, the page is amber, not green. It turns red only when that reading holds the same wrong value and not the official's."],
  ["Give you the message", "On red, you get the official's own words at once, in English, and signed by Sign-Speak's avatar when you ask for it. A report is already written for you to email to the office, and you can add your own words in ASL."],
];

export default function How() {
  const [n, setN] = useState<any>(null);
  useEffect(() => { fetch("/media/numbers.json").then((r) => r.json()).then(setN).catch(() => setN({})); }, []);
  return (
    <Shell active="/how">
      <h1 className="pt-2 text-4xl font-bold tracking-tight sm:pt-6 sm:text-5xl">How it works</h1>
      <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <ol className="space-y-5 text-lg leading-relaxed">{STEPS.map(([h, t], i) => <li key={h}><b>{i + 1}. {h}.</b> {t}</li>)}</ol>
          <h2 className="mt-10 text-2xl font-semibold">When it turns red</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-lg">
            <li><b>Message does not match:</b> two checks in a row find another subject or nonsense.</li>
            <li><b>Says the opposite:</b> two checks in a row find an instruction reversed, such as "stay home" for "evacuate", and a second question agrees each time.</li>
            <li><b>Detail does not match:</b> two separate readings give the same different number, time, date or zone.</li>
            <li><b>No signing:</b> the official talks for 20 seconds and nobody signs.</li>
          </ul>
          <h2 className="mt-10 text-2xl font-semibold">Why not just read the captions?</h2>
          <p className="mt-2 max-w-[65ch] text-lg leading-relaxed">Read them if they are there and they work for you. But captions are English, and ASL is a language of its own, "the primary language of many North Americans who are deaf and hard of hearing" (<a className="underline" href="https://www.nidcd.nih.gov/health/american-sign-language" target="_blank" rel="noreferrer">US National Institute on Deafness</a>). And if you follow the interpreter, nothing tells you to doubt the time you were just given.</p>
          <h2 className="mt-10 text-2xl font-semibold">What it does not do</h2>
          <p className="mt-2 max-w-[65ch] text-lg leading-relaxed">It does not replace interpreters, and it does not grade them. It says that two things do not match, so that someone checks. Sign reading makes mistakes: it misses details that were left out, and it can miss a headshake that means "no". Green means no problem was found, not that the interpreting is good. The avatar is a stopgap for the minutes when nobody on screen is signing the message, and no fluent signer has checked its ASL. No Deaf person has tested Conveyed yet.</p>
          <h2 className="mt-10 text-2xl font-semibold">What is on the Watch page</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-lg">
            <li>No real person signs here. Every signer is Sign-Speak's avatar, following a script we wrote for the test. We tried earlier versions on published videos of real signers too. We had not asked the people in them, so those videos and every result from them are left out.</li>
            <li>Real: the hurricane advisory (US National Hurricane Center), the photo of Irma (NASA) and the words reporters printed from the 2017 briefing. The Zone A order is an exercise. The voices are Sign-Speak text to speech.</li>
            <li>Every run was recorded through the live Check page. Conveyed keeps no video or sound. Sign-Speak receives them to answer, under its own terms.</li>
          </ul>
        </div>
        <aside className="h-fit rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-2xl font-semibold">Measured</h2>
          {n?.lines ? <><ul className="mt-3 space-y-3 text-lg leading-snug">{n.lines.map((l: string) => <li key={l}>{l}</li>)}</ul><p className="mt-4 text-[15px] text-[#555]">{n.method}</p></> : <p className="mt-3 text-mute">Loading…</p>}
        </aside>
      </div>
    </Shell>
  );
}
