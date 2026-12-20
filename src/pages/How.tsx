import { useEffect, useState } from "react";
import { Shell } from "../ui";

export default function How() {
  const [n, setN] = useState<any>(null);
  useEffect(() => { fetch("/media/numbers.json").then((r) => r.json()).then(setN).catch(() => setN({})); }, []);
  return (
    <Shell active="/how">
      <h1 className="pt-2 text-4xl font-bold tracking-tight sm:pt-6 sm:text-5xl">How it works</h1>
      <section className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <ol className="space-y-5 text-lg leading-relaxed">
            <li><b>1. Read the signing.</b> The interpreter's part of the picture streams to Sign-Speak IRIS 5 over a live WebRTC call. Every 10 seconds is one stretch of signing, and IRIS 5 returns its English reading about 1.5 seconds after each stretch ends.</li>
            <li><b>2. Hear the speaker.</b> The briefing's sound goes to Sign-Speak speech recognition in the same call.</li>
            <li><b>3. Compare meaning, not words.</b> Every 10 seconds, the last 30 seconds of what IRIS 5 read are compared with what was said (from 6 seconds before, because interpreters lag) for subject and message. Interpreters restructure English and that is fine. Signing about something else, nonsense or no signing is not.</li>
            <li><b>4. Show it.</b> Green while the signing carries the message. Red, with a short report a hearing official can read, when two checks in a row (each reading the last 30 seconds) find a different subject or nonsense, or when there is speech and no signing for 20 seconds. Red "Says the opposite?" when two checks in a row find the signing plainly contradicting an instruction or safety fact ("stay home" for "evacuate").</li>
            <li><b>5. Point at details.</b> A place, zone, shelter, time or number that the signing states differently gets an amber "Check these details" note. It never raises the alarm on its own, because the sign reader often misreads numbers and names. Every report says where in the briefing to look, so a fluent signer can check it before anyone acts.</li>
          </ol>
          <h2 className="mt-10 text-2xl font-semibold">What it does not do</h2>
          <p className="mt-2 text-lg leading-relaxed">It does not grade a qualified interpreter's word choices and it does not replace interpreters. It catches signing that does not carry the message. Automatic sign reading makes mistakes, so one bad stretch never raises the alarm on its own.</p>
          <h2 className="mt-10 text-2xl font-semibold">Built with the Sign-Speak API</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-lg">
            <li>IRIS 5 realtime sign recognition (iris.5.glance, interim iris.5.glimpse)</li>
            <li>Speech recognition (asr.1) in the same WebRTC call</li>
            <li>Text to speech (tts.1) for the demo briefings' voices</li>
            <li>Sign generation (slg.3.md) for this site's ASL introduction</li>
          </ul>
        </div>
        <aside className="h-fit rounded-2xl bg-white p-6 shadow-sm">
          <h2 className="text-2xl font-semibold">Measured</h2>
          {n && n.lines ? (<>
            <ul className="mt-3 space-y-3 text-lg leading-snug">{n.lines.map((l: string) => <li key={l}>{l}</li>)}</ul>
            <p className="mt-4 text-[15px] text-[#555]">{n.method}</p>
          </>) : <p className="mt-3 text-mute">Loading…</p>}
        </aside>
      </section>
    </Shell>
  );
}
