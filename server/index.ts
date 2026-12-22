// Conveyed server: serves the app, mints Sign-Speak realtime client secrets, scores meaning matches.
// Secrets live only in Fly secrets: SIGN_SPEAK_API_KEY, LLM_API_KEY (OpenAI-compatible relay).
import { join, extname } from "node:path";
import { createHash } from "node:crypto";
import { secondVerdict } from "../src/lib/values";

const PORT = Number(process.env.PORT || 8080);
const DIST = process.env.DIST || join(import.meta.dir, "..", "dist");
const SS = "https://api.sign-speak.com/v1";
const SS_KEY = process.env.SIGN_SPEAK_API_KEY || "";
const LLM_BASE = process.env.LLM_BASE_URL || "https://hk-llm-relay.fly.dev/v1";
const LLM_KEY = process.env.LLM_API_KEY || "";
const LLM_MODEL = process.env.LLM_MODEL || "gpt-6-luna";
// Live sessions cost Sign-Speak credit; cap them per day and per visitor.
const DAILY_SESSIONS = Number(process.env.DAILY_SESSIONS || 60);
const IP_SESSIONS_PER_HOUR = Number(process.env.IP_SESSIONS_PER_HOUR || 6);

let day = new Date().toISOString().slice(0, 10);
let sessionsToday = 0;
let judgeSessionsToday = 0;
const JUDGE_CODE = (process.env.JUDGE_CODE || "").trim();
const JUDGE_SESSIONS = Number(process.env.JUDGE_SESSIONS || 40);
const ipLog = new Map<string, number[]>();
const scoreCache = new Map<string, any>();
// /api/score calls a paid LLM: cap it per visitor (a live check needs about 6 calls a minute)
const SCORE_PER_MIN = Number(process.env.SCORE_PER_MIN || 20);
const scoreLog = new Map<string, number[]>();
// a second look re-reads 10 s of signing with the larger IRIS 5 model; the ASL answer signs up to 260 characters. Both cost credit.
const DAILY_LOOKS = Number(process.env.DAILY_LOOKS || 150);
const DAILY_ASL = Number(process.env.DAILY_ASL || 40);
let looksToday = 0, aslToday = 0;
// The counters above live in memory and start again when the machine sleeps. The real guard is Sign-Speak's own usage report,
// which survives a restart: visitors stop at a daily spend and at a reserve kept for the judges' link.
const CREDIT_TOTAL = Number(process.env.CREDIT_TOTAL || 400);          // the hackathon credit
const CREDIT_SINCE = Number(process.env.CREDIT_SINCE || 1797206400);   // 14 Dec 2026, before the first call
const RESERVE_JUDGES = Number(process.env.RESERVE_JUDGES || 45);       // visitors stop here
const RESERVE_LAST = Number(process.env.RESERVE_LAST || 3);            // everybody stops here
const PUBLIC_CREDITS_PER_DAY = Number(process.env.PUBLIC_CREDITS_PER_DAY || 12);
let usage = { at: 0, left: Infinity, today: 0 };
async function credits() {
  if (Date.now() - usage.at < 45_000 || !SS_KEY) return usage;
  try {
    const r = await fetch(SS + "/usage?start_time=" + CREDIT_SINCE, { headers: { authorization: "Bearer " + SS_KEY }, signal: AbortSignal.timeout(4000) });
    if (r.ok) {
      const rows: any[] = (await r.json()).data || [], d0 = Math.floor(Date.now() / 86400_000) * 86400;
      const sum = (xs: any[]) => xs.reduce((a, x) => a + (Number(x.credits) || 0), 0);
      usage = { at: Date.now(), left: CREDIT_TOTAL - sum(rows), today: sum(rows.filter((x) => x.start_time >= d0)) };
    }
  } catch {}
  return usage;   // if the report cannot be read, the last one counts, and the counters above still hold
}
async function spent(judge: boolean): Promise<string | null> {
  const u = await credits();
  if (u.left <= RESERVE_LAST) return "The Sign-Speak credit for live checks is used up. The recorded runs still work.";
  if (!judge && (u.left <= RESERVE_JUDGES || u.today >= PUBLIC_CREDITS_PER_DAY)) return "Today's live checks for visitors are used up. The recorded runs still work.";
  return null;
}
const isJudgeCode = (v: unknown) => !!JUDGE_CODE && String(v || "").trim() === JUDGE_CODE;
const extraLog = new Map<string, number[]>();
function overPerHour(kind: string, ip: string, max: number) {
  const now = Date.now(), k = kind + ip, hits = (extraLog.get(k) || []).filter((t) => now - t < 3600_000);
  if (hits.length >= max) return true;
  hits.push(now); extraLog.set(k, hits); return false;
}
function rollDay() {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; sessionsToday = 0; judgeSessionsToday = 0; looksToday = 0; aslToday = 0; }
}
async function ssJob(path: string, body: unknown, maxMs: number): Promise<any> {
  const h = { authorization: "Bearer " + SS_KEY, "content-type": "application/json" };
  const r = await fetch(SS + path, { method: "POST", headers: h, body: JSON.stringify(body) });
  let j: any = await r.json().catch(() => ({}));
  if (!r.ok || !j.id) throw Object.assign(new Error(j?.error?.message || "Sign-Speak refused the request"), { status: 502 });
  const t0 = Date.now();
  while (!["completed", "failed", "canceled"].includes(j.status)) {
    if (Date.now() - t0 > maxMs) throw Object.assign(new Error("Sign-Speak took too long"), { status: 504 });
    await new Promise((s) => setTimeout(s, 700));
    const p = await fetch(SS + path + "/" + j.id, { headers: h });
    if (p.ok) j = await p.json();
  }
  if (j.status !== "completed") throw Object.assign(new Error(j?.error?.message || "Sign-Speak could not finish"), { status: 502 });
  return j;
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
function clientIp(req: Request) {
  return (req.headers.get("fly-client-ip") || req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
}

// The scoring prompt is word for word eval/prompt_v3.txt.
const PROMPT_SYSTEM = "You compare what a speaker said with what a sign language interpreter signed, to check whether the interpreter is conveying the speaker's message.";
const PROMPT_V3 = "During a live briefing, a speaker talks and an ASL interpreter interprets. An automatic sign-language reader produced an English reading of the interpreter's signing over about 30 seconds. The speaker text covers the same 30 seconds plus a few seconds before (interpreters lag).\n\nSpeaker text:\n\"\"\"{s}\"\"\"\n\nReading of the interpreter's signing:\n\"\"\"{i}\"\"\"\n\nThe automatic reader makes many mistakes: words, numbers, names and details are often wrong even when the interpreter is doing a good job. Answer two questions.\n1. score: is the signing about the same subject and message as the speech? 0 to 100: 100 = clearly the same message; 60 = the same subject, with some of the same points; 30 = a related subject; 0 = a different subject, nonsense, or nothing signed.\n2. contradiction: does the signing clearly tell people to do the opposite of an instruction the speaker gave, or clearly state the opposite of a safety fact the speaker gave (for example: evacuate vs stay home, leave vs stay, safe vs not safe, do vs do not)? Ignore numbers, names, places and small details, because the reader often gets those wrong. Only true when the opposite is stated plainly.\nReply with JSON only: {\"score\": n, \"contradiction\": true or false, \"why\": \"max 12 words\"}";
const PROMPT_USER = (s: string, i: string) => PROMPT_V3.replace("{s}", s).replace("{i}", i);
// Details check (eval/prompt_details.txt): places, zones, times and numbers that the signing states differently.
// It never raises the alarm on its own (the reader misreads numbers and names); it lists what a fluent signer should check.
const PROMPT_DETAILS = "During a live briefing, a speaker talks and an ASL interpreter interprets. An automatic sign-language reader produced an English reading of the interpreter's signing over about 30 seconds.\n\nSpeaker text:\n\"\"\"{s}\"\"\"\n\nReading of the interpreter's signing:\n\"\"\"{i}\"\"\"\n\nList the specific safety details where the signing gives a DIFFERENT value than the speaker for the same item. Only these kinds of item: a named place, zone, shelter, road or area, including where people should go and whether it is open, closed or full; a time, date or day; a number or amount. Example: said \"zones A and B\", signed \"zones C and D\". Do not list: details the signing leaves out; vague or missing words; different wording with the same meaning (\"persons\" vs \"people\"); instructions or warnings that are reversed or denied (those are checked separately); who does what. Most of the time the list is empty.\nReply with JSON only: {\"diffs\": [{\"said\": \"max 6 words from the speaker\", \"signed\": \"max 6 words from the reading\"}]} with at most 3 items.";
const detailCache = new Map<string, any>();
// Same filter as eval/score_P.py: drop a listed difference when the signed side only leaves words out or says the same words.
const NUMW: Record<string, string> = Object.fromEntries("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ").map((w, n) => [w, String(n)]));
Object.assign(NUMW, { thirty: "30", forty: "40", fifty: "50", sixty: "60", seventy: "70", eighty: "80", ninety: "90" });
const STOPD = new Set("a an the and or of to in on at is are be for from by with that this it will can there which who you we they".split(" "));
const toks = (t: string) => new Set((t.toLowerCase().match(/[a-z0-9]+/g) || []).map((w) => NUMW[w] || w).map((w) => (/(ch|sh|x|s)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w)).filter((w) => !STOPD.has(w)));
const keepDiff = (d: { said: string; signed: string }) => { const a = toks(d.said), b = toks(d.signed); const extra = [...b].some((w) => !a.has(w)); const same = a.size === b.size && [...a].every((w) => b.has(w)); return extra && !same; };
async function details(said: string, signed: string) {
  if (!said.trim() || !signed.trim()) return [];
  const key = createHash("sha256").update("d\u0000" + said + "\u0000" + signed).digest("hex");
  if (detailCache.has(key)) return detailCache.get(key);
  const r = await fetch(LLM_BASE + "/chat/completions", {
    method: "POST",
    headers: { authorization: "Bearer " + LLM_KEY, "content-type": "application/json" },
    body: JSON.stringify({ model: LLM_MODEL, temperature: 0, messages: [{ role: "system", content: PROMPT_SYSTEM }, { role: "user", content: PROMPT_DETAILS.replace("{s}", said.slice(0, 3000)).replace("{i}", signed.slice(0, 3000)) }] }),
  }).catch(() => null);
  if (!r || !r.ok) return [];
  const j: any = await r.json().catch(() => ({}));
  const text = j.choices?.[0]?.message?.content || "";
  let out: { said: string; signed: string }[] = [];
  try { const jm = text.match(/\{[\s\S]*\}/); const p = JSON.parse(jm ? jm[0] : text); out = (p.diffs || []).filter((d: any) => d && d.said && d.signed && keepDiff({ said: String(d.said), signed: String(d.signed) })).slice(0, 3).map((d: any) => ({ said: String(d.said).slice(0, 80), signed: String(d.signed).slice(0, 80) })); } catch {}
  detailCache.set(key, out);
  if (detailCache.size > 5000) detailCache.clear();
  return out;
}
// Second look: the 10 s window that held the wrong detail is read again by IRIS 5 Gaze, on its own.
// Confirmed only if that reading holds the same wrong value and not the official's (src/lib/values.ts).
const LOOK_MODEL = "iris.5.gaze";
async function secondLook(req: Request) {
  rollDay();
  if (!SS_KEY) return json({ error: "live mode is not configured" }, 503);
  if (Number(req.headers.get("content-length") || 0) > 6_000_000) return json({ error: "clip too large" }, 413);
  if (looksToday >= DAILY_LOOKS || overPerHour("look", clientIp(req), 40)) return json({ error: "No second looks left right now." }, 429);
  const f = await req.formData(); const clip = f.get("clip");
  const no = await spent(isJudgeCode(f.get("judge"))); if (no) return json({ error: no }, 429);
  const first = { said: String(f.get("item_said") || "").slice(0, 80), signed: String(f.get("item_signed") || "").slice(0, 80) };
  if (!(clip instanceof Blob) || clip.size > 6_000_000 || !first.signed || !first.said) return json({ error: "clip, item_said and item_signed are needed" }, 400);
  looksToday++;
  const data = Buffer.from(await clip.arrayBuffer()).toString("base64");
  const j = await ssJob("/sign/translations", { model: LOOK_MODEL, input: { data, mime_type: (clip.type || "video/webm").split(";")[0] } }, 45_000);
  const reading = String(j.text || "").trim();
  return json({ model: LOOK_MODEL, reading, verdict: secondVerdict(reading, first.said, first.signed) });
}

// The official's own words, signed by the Sign-Speak avatar.
const aslCache = new Map<string, Uint8Array>();
async function aslAnswer(req: Request) {
  rollDay();
  const b = await readJson(req); const text = String(b.text || "").replace(/\s+/g, " ").trim();
  if (!text || text.length > 260) return json({ error: "text must be 1 to 260 characters" }, 400);
  const key = createHash("sha256").update(text).digest("hex").slice(0, 32);
  if (!aslCache.has(key)) {
    if (!SS_KEY) return json({ error: "live mode is not configured" }, 503);
    const no = await spent(isJudgeCode(b.judge)); if (no) return json({ error: "No more ASL answers right now. The English is above." }, 429);
    if (aslToday >= DAILY_ASL || overPerHour("asl", clientIp(req), 8)) return json({ error: "No more ASL answers right now. The English is above." }, 429);
    aslToday++;
    const j = await ssJob("/sign/generations", { model: "slg.3.md", input: { text }, avatar: "v2-subject-2", background: "solid", background_color: "#F6F4EF" }, 90_000);
    const v = await fetch(j.output.url); if (!v.ok) return json({ error: "the video could not be fetched" }, 502);
    if (aslCache.size > 60) aslCache.clear();
    aslCache.set(key, new Uint8Array(await v.arrayBuffer()));
  }
  return json({ url: "/api/asl/" + key + ".mp4" });
}
async function readJson(req: Request): Promise<any> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 20000) throw Object.assign(new Error("body too large (max 20 KB)"), { status: 413 });
  const t = await req.text();
  if (t.length > 20000) throw Object.assign(new Error("body too large (max 20 KB)"), { status: 413 });
  try { return t ? JSON.parse(t) : {}; } catch { throw Object.assign(new Error("body is not JSON"), { status: 400 }); }
}

// "Says the opposite" needs a second opinion, word for word eval/prompt_opposite.txt: a speaker who names two possible orders
// (stay inside, or leave) must not raise it when the reading holds only one of them.
const PROMPT_OPPOSITE = "A speaker talks at a live briefing and an ASL interpreter interprets. An automatic sign-language reader produced an English reading of the signing over about 30 seconds. The speaker text covers the same 30 seconds plus a few seconds before. The reader leaves sentences out, changes their order and gets words wrong.\n\nSpeaker text:\n\"\"\"{s}\"\"\"\n\nReading of the interpreter's signing:\n\"\"\"{i}\"\"\"\n\nSomeone claims that the signing tells people the opposite of what the speaker said. Check that claim.\n1. \"signed\": copy the one sentence of the reading that would be the opposite.\n2. \"speaker_says_it_too\": true if the speaker, anywhere in the text above, also says or allows what that sentence says. For example the speaker names two possible orders (stay inside, or leave) and the reading has only one of them, or has them in another order.\n3. \"opposite\": true only if that sentence plainly tells people to do what the speaker told them not to do, or not to do what the speaker told them to do, or states the reverse of a safety fact, and the speaker never says or allows it.\nReply with JSON only: {\"signed\": \"...\", \"speaker_says_it_too\": true or false, \"opposite\": true or false}";
async function plainlyOpposite(said: string, signed: string): Promise<boolean> {
  const r = await fetch(LLM_BASE + "/chat/completions", {
    method: "POST",
    headers: { authorization: "Bearer " + LLM_KEY, "content-type": "application/json" },
    body: JSON.stringify({ model: LLM_MODEL, temperature: 0, messages: [{ role: "system", content: PROMPT_SYSTEM }, { role: "user", content: PROMPT_OPPOSITE.replace("{s}", () => said.slice(0, 3000)).replace("{i}", () => signed.slice(0, 3000)) }] }),
  }).catch(() => null);
  if (!r || !r.ok) return false;
  const j: any = await r.json().catch(() => ({}));
  try { const p = JSON.parse(((j.choices?.[0]?.message?.content || "").match(/\{[\s\S]*\}/) || ["{}"])[0]); return !!p.opposite && !p.speaker_says_it_too; } catch { return false; }
}
async function score(said: string, signed: string) {
  const key = createHash("sha256").update(said + "\u0000" + signed).digest("hex");
  if (scoreCache.has(key)) return { ...scoreCache.get(key), cached: true };
  if (!said.trim()) return { score: null, reason: "nothing said yet" };
  const iris = signed.trim() || "(empty: the reader returned no text)";
  const r = await fetch(LLM_BASE + "/chat/completions", {
    method: "POST",
    headers: { authorization: "Bearer " + LLM_KEY, "content-type": "application/json" },
    body: JSON.stringify({ model: LLM_MODEL, temperature: 0, messages: [{ role: "system", content: PROMPT_SYSTEM }, { role: "user", content: PROMPT_USER(said.slice(0, 3000), iris.slice(0, 3000)) }] }),
  });
  if (!r.ok) return { score: null, reason: "scorer unavailable", status: r.status };
  const j: any = await r.json();
  const text = j.choices?.[0]?.message?.content || "";
  let out: any = { score: null, reason: "unreadable score", contradiction: false };
  try { const jm = text.match(/\{[\s\S]*\}/); const p = JSON.parse(jm ? jm[0] : text); out = { score: Math.max(0, Math.min(100, Number(p.score))), contradiction: !!p.contradiction, reason: String(p.why || "").slice(0, 140) }; } catch {}
  if (out.contradiction) out.contradiction = await plainlyOpposite(said, iris);
  if (out.score !== null) scoreCache.set(key, out);
  if (scoreCache.size > 5000) scoreCache.clear();
  return out;
}

async function mintSecret(req: Request) {
  rollDay();
  if (!SS_KEY) return json({ error: "live mode is not configured" }, 503);
  let body: any = {};
  try { body = await readJson(req); } catch {}
  const isJudge = isJudgeCode(body.judge);
  const no = await spent(isJudge); if (no) return json({ error: no, code: "credit_cap" }, 429);
  if (isJudge && judgeSessionsToday >= JUDGE_SESSIONS) return json({ error: "Today's judge sessions are used up. The recorded runs still work.", code: "judge_cap" }, 429);
  if (!isJudge && sessionsToday >= DAILY_SESSIONS) return json({ error: "Today's live sessions are used up. The recorded runs still work.", code: "daily_cap" }, 429);
  const ip = clientIp(req);
  const now = Date.now();
  const hits = (ipLog.get(ip) || []).filter((t) => now - t < 3600_000);
  if (!isJudge && hits.length >= IP_SESSIONS_PER_HOUR) return json({ error: "Too many live sessions from this address this hour.", code: "ip_cap" }, 429);
  const withAudio = !!body.audio;
  const session: any = {
    modalities: withAudio ? ["slr", "asr"] : ["slr"],
    slr: { model: "iris.5.glance", interim: { model: "iris.5.glimpse", rate_hz: 3 }, fps: 30 },
    metadata: { app: "conveyed" },
  };
  const r = await fetch(SS + "/realtime/client_secrets", {
    method: "POST",
    headers: { authorization: "Bearer " + SS_KEY, "content-type": "application/json", "x-conveyed": "1" },
    body: JSON.stringify({ expires_after_seconds: 120, session }),
  });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: j?.error?.message || "Sign-Speak refused the session", code: j?.error?.code, status: r.status }, 502);
  hits.push(now); ipLog.set(ip, hits); if (isJudge) judgeSessionsToday++; else sessionsToday++;
  return json({ client_secret: j.client_secret, ice_servers: j.ice_servers || [], session: j.session, max_seconds: 180 });
}

const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm", ".woff2": "font/woff2", ".vtt": "text/vtt", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8" };

function sendVideo(req: Request, bytes: Uint8Array) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || ""); const size = bytes.length;
  const base = { "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "private, max-age=3600" };
  if (!m) return new Response(bytes, { headers: base });
  const start = m[1] ? Number(m[1]) : 0, end = Math.min(size - 1, m[2] ? Number(m[2]) : size - 1);
  return new Response(bytes.slice(start, end + 1), { status: 206, headers: { ...base, "content-range": `bytes ${start}-${end}/${size}` } });
}
async function serveStatic(req: Request, path: string) {
  let p = decodeURIComponent(path);
  if (p.includes("..")) return new Response("bad path", { status: 400 });
  let f = Bun.file(join(DIST, p));
  let status = 200;
  if (p === "/" || !(await f.exists())) { if (extname(p)) return new Response("not found", { status: 404 }); if (!["/", "/be", "/check", "/how", "/report", "/watch"].includes(p.replace(/\/+$/, "") || "/")) status = 404; f = Bun.file(join(DIST, "index.html")); }
  const type = MIME[extname(f.name || "")] || "application/octet-stream";
  const cache = (p.startsWith("/assets/") ? "public, max-age=31536000, immutable" : p.startsWith("/media/") ? "public, max-age=86400" : "no-cache");
  // Range support for video
  const range = req.headers.get("range");
  if (range && (type.startsWith("video") || type.startsWith("audio"))) {
    const size = f.size; const m = /bytes=(\d*)-(\d*)/.exec(range);
    const start = m && m[1] ? Number(m[1]) : 0; const end = m && m[2] ? Number(m[2]) : size - 1;
    return new Response(f.slice(start, end + 1), { status: 206, headers: { "content-type": type, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "content-length": String(end - start + 1), "cache-control": cache } });
  }
  return new Response(f, { status, headers: { "content-type": type, "cache-control": cache, "accept-ranges": "bytes" } });
}

Bun.serve({
  port: PORT,
  idleTimeout: 120,
  async fetch(req) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/api/health") return json({ ok: true, live: !!SS_KEY, visitors: (await spent(false)) || sessionsToday >= DAILY_SESSIONS ? "closed" : "open", judges: (await spent(true)) || judgeSessionsToday >= JUDGE_SESSIONS ? "closed" : "open" });
      if (url.pathname === "/api/session" && req.method === "POST") return await mintSecret(req);
      if (url.pathname === "/api/score" && req.method === "POST") {
        const b: any = await readJson(req);
        if ((b.said !== undefined && typeof b.said !== "string") || (b.signed !== undefined && typeof b.signed !== "string")) return json({ error: "said and signed must be strings" }, 400);
        const ip = clientIp(req), now = Date.now();
        const hits = (scoreLog.get(ip) || []).filter((t) => now - t < 60_000);
        if (hits.length >= SCORE_PER_MIN) return json({ error: "Too many scoring calls from this address; try again in a minute." }, 429);
        hits.push(now); scoreLog.set(ip, hits);
        const said = String(b.said || ""), signed = String(b.signed || "");
        const [s, d] = await Promise.all([score(said, signed), b.details === false ? Promise.resolve([]) : details(said, signed)]);
        return json({ ...s, details: d });
      }
      if (url.pathname === "/api/second-look" && req.method === "POST") return await secondLook(req);
      if (url.pathname === "/api/asl" && req.method === "POST") return await aslAnswer(req);
      const av = /^\/api\/asl\/([0-9a-f]{32})\.mp4$/.exec(url.pathname);
      if (av) { const v = aslCache.get(av[1]); return v ? sendVideo(req, v) : new Response("not found", { status: 404 }); }
      if (url.pathname.startsWith("/api/")) return json({ error: "not found" }, 404);
      return await serveStatic(req, url.pathname);
    } catch (e: any) {
      return json({ error: String(e?.message || e) }, e?.status || 500);
    }
  },
});
console.log("conveyed on :" + PORT);
