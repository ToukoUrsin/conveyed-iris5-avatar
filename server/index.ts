// Conveyed server: serves the app, mints Sign-Speak realtime client secrets, scores meaning matches.
// Secrets live only in Fly secrets: SIGN_SPEAK_API_KEY, LLM_API_KEY (OpenAI-compatible relay).
import { join, extname } from "node:path";
import { createHash } from "node:crypto";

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
const ipLog = new Map<string, number[]>();
const scoreCache = new Map<string, any>();

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
}
function clientIp(req: Request) {
  return (req.headers.get("fly-client-ip") || req.headers.get("x-forwarded-for") || "local").split(",")[0].trim();
}

// The scoring prompt is word for word eval/prompt_v3.txt (pre-registered in eval/PREREG3.md).
const PROMPT_SYSTEM = "You compare what a speaker said with what a sign language interpreter signed, to check whether the interpreter is conveying the speaker's message.";
const PROMPT_V3 = "During a live briefing, a speaker talks and an ASL interpreter interprets. An automatic sign-language reader produced an English reading of the interpreter's signing over about 30 seconds. The speaker text covers the same 30 seconds plus a few seconds before (interpreters lag).\n\nSpeaker text:\n\"\"\"{s}\"\"\"\n\nReading of the interpreter's signing:\n\"\"\"{i}\"\"\"\n\nThe automatic reader makes many mistakes: words, numbers, names and details are often wrong even when the interpreter is doing a good job. Answer two questions.\n1. score: is the signing about the same subject and message as the speech? 0 to 100: 100 = clearly the same message; 60 = the same subject, with some of the same points; 30 = a related subject; 0 = a different subject, nonsense, or nothing signed.\n2. contradiction: does the signing clearly tell people to do the opposite of an instruction the speaker gave, or clearly state the opposite of a safety fact the speaker gave (for example: evacuate vs stay home, leave vs stay, safe vs not safe, do vs do not)? Ignore numbers, names, places and small details, because the reader often gets those wrong. Only true when the opposite is stated plainly.\nReply with JSON only: {\"score\": n, \"contradiction\": true or false, \"why\": \"max 12 words\"}";
const PROMPT_USER = (s: string, i: string) => PROMPT_V3.replace("{s}", s).replace("{i}", i);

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
  if (out.score !== null) scoreCache.set(key, out);
  if (scoreCache.size > 5000) scoreCache.clear();
  return out;
}

async function mintSecret(req: Request) {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; sessionsToday = 0; }
  if (!SS_KEY) return json({ error: "live mode is not configured" }, 503);
  if (sessionsToday >= DAILY_SESSIONS) return json({ error: "Today's live sessions are used up. The recorded runs still work.", code: "daily_cap" }, 429);
  const ip = clientIp(req);
  const now = Date.now();
  const hits = (ipLog.get(ip) || []).filter((t) => now - t < 3600_000);
  if (hits.length >= IP_SESSIONS_PER_HOUR) return json({ error: "Too many live sessions from this address this hour.", code: "ip_cap" }, 429);
  let body: any = {};
  try { body = await req.json(); } catch {}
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
  hits.push(now); ipLog.set(ip, hits); sessionsToday++;
  return json({ client_secret: j.client_secret, ice_servers: j.ice_servers || [], session: j.session, max_seconds: 180 });
}

const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp4": "video/mp4", ".webm": "video/webm", ".woff2": "font/woff2", ".vtt": "text/vtt", ".mp3": "audio/mpeg", ".txt": "text/plain; charset=utf-8" };

async function serveStatic(req: Request, path: string) {
  let p = decodeURIComponent(path);
  if (p.includes("..")) return new Response("bad path", { status: 400 });
  let f = Bun.file(join(DIST, p));
  let status = 200;
  if (p === "/" || !(await f.exists())) { if (extname(p)) return new Response("not found", { status: 404 }); if (!["/", "/be", "/check", "/how", "/record"].includes(p.replace(/\/+$/, "") || "/")) status = 404; f = Bun.file(join(DIST, "index.html")); }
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
  idleTimeout: 60,
  async fetch(req) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/api/health") return json({ ok: true, live: !!SS_KEY, sessionsToday, dailyCap: DAILY_SESSIONS });
      if (url.pathname === "/api/session" && req.method === "POST") return await mintSecret(req);
      if (url.pathname === "/api/score" && req.method === "POST") {
        const b: any = await req.json().catch(() => ({}));
        return json(await score(String(b.said || ""), String(b.signed || "")));
      }
      return await serveStatic(req, url.pathname);
    } catch (e: any) {
      return json({ error: String(e?.message || e) }, 500);
    }
  },
});
console.log("conveyed on :" + PORT);
