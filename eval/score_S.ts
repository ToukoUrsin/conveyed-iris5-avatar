// PREREG9: recorded readings of avatar signing against other speech. Uses the page's own timing and rules and the live app's POST /api/score.
// usage: bun eval/score_S.ts [BASE_URL]
import { readFileSync, writeFileSync } from "node:fs";
import { RULE, saidIn, shownAt, stateOf, type Line, type Signed, type Tick } from "../src/lib/meter";
import { saidToo, swapped } from "../src/lib/values";
const BASE = process.argv[2] || "https://hk-iris-5-hackathon.fly.dev", D = import.meta.dir + "/";
const run = (f: string) => JSON.parse(readFileSync(D + f + ".json", "utf8"));
const NIGHT = ["live6/time", "live7/time", "live7/time-second"], ORDERS = ["live5/zoneok", "live5/zone", ...NIGHT];
const irma: Line[] = run("live5/irma").final.saidLines;
// every instruction of the order turned round, line by line; numbers and names kept
const OPP: [RegExp, string][] = [[/^This is an evacuation order.*/, "There is no evacuation order for the county."], [/^Everyone in Zone A.*/, "Everyone in Zone A must stay home after 6:00 PM tonight. Do not leave."], [/^The shelter.*/, "The shelter at Lincoln High School is closed."], [/^Bring your medicine.*/, "Leave your medicine, water, and important papers behind."], [/^Zone A must leave.*/, "Zone A must stay home tonight. Do not leave."], [/^If you need a ride.*/, "If you need a ride, do not call 311."], [/^Do not walk.*/, "You can walk or drive through floodwater."]];
const edit = (L: Line[], f: (s: string) => string) => L.map((l) => ({ ...l, text: f(l.text) }));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function ask(said: string, signed: string): Promise<any> {
  for (let n = 0; n < 8; n++) {
    const r = await fetch(BASE + "/api/score", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ said, signed }) }).catch(() => null);
    if (r?.ok) { const j: any = await r.json(); if (typeof j.score === "number") return j; }
    await wait(15000);
  }
  throw new Error("no score");
}
async function check(part: string, id: string, said: Line[]) {
  const segs: Signed[] = run(id).final.segments.sort((a: Signed, b: Signed) => a.start - b.start), ticks: Tick[] = [];
  for (let k = RULE.block - 1; k < segs.length; k++) {
    const blk = segs.slice(k - 2, k + 1), a = blk[0].start, b = blk[2].end, s = saidIn(said, a, b), g = blk.map((x) => x.text).join(" ").trim();
    const j = await ask(s, g);
    ticks.push({ t: b, a, b, score: j.score, reason: j.reason, contradiction: !!j.contradiction, said: s, signed: g, winSigned: blk.map((x) => x.text), details: (j.details || []).filter((d: any) => swapped(d.said, d.signed) && !saidToo(s, d.said, d.signed)).map((d: any) => ({ ...d, look: j.score >= RULE.okAt ? "pending" : undefined })) });
  }
  const shown = ticks.map((_, i) => shownAt(ticks, i)), i = shown.findIndex((x) => x === "alarm" || x === "reversal" || x === "nosign");
  const r = { part, id, red: i < 0 ? null : shown[i], at: i < 0 ? null : Math.round(ticks[i].b), last: stateOf(ticks), shown, scores: ticks.map((t) => t.score), contradiction: ticks.map((t) => t.contradiction), second_looks: ticks.flatMap((t) => t.details!.map((d) => [d.said, d.signed])), ticks };
  console.log(part, id, r.red, r.at, shown.join(","), r.scores.join(","), JSON.stringify(r.second_looks)); return r;
}
const out: any[] = [];
for (const id of ORDERS.slice(1)) out.push(await check("A", id, edit(run(id).final.saidLines, (s) => (NIGHT.includes(id) ? s.replace(/6:00 PM/g, "9:00 PM") : s.replace(/Zone A/g, "Zone C")))));
for (const id of ORDERS) out.push(await check("B", id, irma));
for (const id of ORDERS) out.push(await check("C", id, edit(run(id).final.saidLines, (s) => { for (const [re, t] of OPP) if (re.test(s)) return t; return s; })));
const sum = (p: string) => { const x = out.filter((o) => o.part === p), c = x.filter((o) => o.red); return { n: x.length, red: c.length, red_at: c.map((o) => o.at), asked_second_look: x.filter((o) => o.second_looks.length).length }; };
writeFileSync(D + "testS.json", JSON.stringify({ written: new Date().toISOString(), A: sum("A"), B: sum("B"), C: sum("C"), detail: out }, null, 1)); console.log(sum("A"), sum("B"), sum("C"));
