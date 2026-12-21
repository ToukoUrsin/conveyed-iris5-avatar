import { useState } from "react";
import { Shell } from "../ui";
import { AslReport } from "./AslReport";

// For the Deaf viewer who saw it first: a report in their own language, with the facts a hearing office needs.
export default function ReportPage() {
  const [where, setWhere] = useState("");
  const [when, setWhen] = useState("");
  const evidence = `Briefing: ${where || "(not given)"}\nWhen: ${when || "(not given)"}\nThe interpreter on screen was not signing what the speaker said. Please check the recording at this time with a qualified interpreter, and book a qualified interpreter (or a Deaf interpreter team) for the next briefing.\nYou can check a recording yourself with Conveyed: https://hk-iris-5-hackathon.fly.dev/check`;
  return (
    <Shell active="/report">
      <section className="max-w-3xl pt-2 sm:pt-6">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">You saw it first. Report it in ASL.</h1>
        <p className="mt-3 text-lg text-mute sm:text-xl">Deaf viewers are the first to see that an interpreter is not signing the message. Sign what you saw: IRIS 5 turns it into English you can check and edit, and Conveyed adds what a hearing office needs to act. Then email it, or run the briefing through Check a broadcast to add the meter's evidence.</p>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">Which briefing<input value={where} onChange={(e) => setWhere(e.target.value)} placeholder="e.g. County storm briefing, Channel 7" className="mt-1 block w-full rounded-xl bg-white px-4 py-3 text-base font-normal shadow-sm" /></label>
          <label className="block text-sm font-semibold">When<input value={when} onChange={(e) => setWhen(e.target.value)} placeholder="e.g. today 2:10 pm" className="mt-1 block w-full rounded-xl bg-white px-4 py-3 text-base font-normal shadow-sm" /></label>
        </div>
        <div className="mt-4 rounded-2xl bg-white p-5 shadow-sm"><AslReport evidence={evidence} autoOpen /></div>
        <h2 className="mt-10 text-2xl font-semibold">Where to send it</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-lg">
          <li>The office that held the briefing. In the US, every state or local government body with 50 or more employees must name an ADA coordinator who takes these complaints (28 CFR 35.107).</li>
          <li>The TV station or channel that carried it.</li>
          <li>Add a link to a recording if there is one, and the time.</li>
        </ul>
      </section>
    </Shell>
  );
}
