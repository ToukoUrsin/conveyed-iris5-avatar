import { useEffect, useState } from "react";
import { Shell } from "../ui";

type Numbers = { [k: string]: any };
export default function How() {
  const [n, setN] = useState<Numbers | null>(null);
  useEffect(() => { fetch("/media/numbers.json").then((r) => r.json()).then(setN).catch(() => setN({})); }, []);
  return (
    <Shell active="/how">
      <section className="max-w-3xl pt-4 sm:pt-8">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">How it works</h1>
        <ol className="mt-6 space-y-4 text-lg">
          <li><b>1. Read the signing.</b> The interpreter's part of the picture streams to Sign-Speak IRIS 5 over a live WebRTC call. Continuous lock-in returns English phrase by phrase while the interpreter is still signing.</li>
          <li><b>2. Hear the speaker.</b> The briefing's sound goes to Sign-Speak speech recognition in the same call.</li>
          <li><b>3. Compare meaning, not words.</b> Every 3 seconds the last few seconds of speech and of signing are compared for meaning. Interpreters restructure and lag; that is fine. Signing about something else, nonsense or no signing is not.</li>
          <li><b>4. Show it.</b> Green while the signing carries the message. Red, with a report a hearing official can read in seconds, when it stops. A fluent signer reviews every report.</li>
        </ol>
        {n && n.headline && (
          <div className="mt-10 rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="text-2xl font-semibold">Measured</h2>
            <ul className="mt-3 space-y-2 text-lg">{(n.lines || []).map((l: string) => <li key={l}>{l}</li>)}</ul>
            <p className="mt-3 text-sm text-mute">{n.method}</p>
          </div>
        )}
        <div className="mt-10">
          <h2 className="text-2xl font-semibold">What it does not do</h2>
          <p className="mt-2 text-lg">It catches signing that does not carry the message: wrong topic, nonsense, nothing signed. It does not grade a qualified interpreter's word choices, and it does not replace interpreters. Automatic sign reading makes mistakes; the alarm waits for several checks in a row, and a person reviews every report.</p>
        </div>
      </section>
    </Shell>
  );
}
