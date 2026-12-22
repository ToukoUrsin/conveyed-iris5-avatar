// One Sign-Speak realtime (WebRTC) call: a video track goes in, recognition events come out.
export type SSEvent = { type: string; [k: string]: any };
export type SessionInfo = { client_secret: { value: string }; ice_servers: RTCIceServer[]; max_seconds?: number };

export class SignSpeakCall {
  pc: RTCPeerConnection | null = null;
  ch: RTCDataChannel | null = null;
  callUrl: URL | null = null;
  secret = "";
  onEvent: (e: SSEvent) => void = () => {};
  t0 = 0;

  async open(info: SessionInfo, video: MediaStreamTrack, audio?: MediaStreamTrack | null) {
    this.secret = info.client_secret.value;
    const pc = new RTCPeerConnection({ iceServers: info.ice_servers });
    this.pc = pc;
    const ch = pc.createDataChannel("sign-speak-events");
    this.ch = ch;
    ch.onmessage = (m) => { try { const e = JSON.parse(m.data); e._t = (performance.now() - this.t0) / 1000; this.onEvent(e); } catch {} };
    const stream = new MediaStream(audio ? [audio, video] : [video]);
    // The server reads the first media section as audio and the second as video.
    if (audio) pc.addTrack(audio, stream); else pc.addTransceiver("audio", { direction: "sendonly" });
    pc.addTrack(video, stream);
    await pc.setLocalDescription(await pc.createOffer());
    await new Promise<void>((res) => {
      if (pc.iceGatheringState === "complete") return res();
      const t = setTimeout(res, 3000);
      pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } });
    });
    this.t0 = performance.now();
    const r = await fetch("https://api.sign-speak.com/v1/realtime/calls", {
      method: "POST",
      headers: { Authorization: "Bearer " + this.secret, "Content-Type": "application/sdp" },
      body: pc.localDescription!.sdp,
    });
    if (r.status !== 201) throw new Error("Sign-Speak call refused (" + r.status + ")");
    this.callUrl = new URL(r.headers.get("Location") || "", "https://api.sign-speak.com");
    await pc.setRemoteDescription({ type: "answer", sdp: await r.text() });
    await new Promise<void>((res, rej) => {
      if (ch.readyState === "open") return res();
      ch.onopen = () => res();
      setTimeout(() => rej(new Error("data channel did not open")), 15000);
    });
  }

  send(e: SSEvent) {
    if (this.ch?.readyState === "open") this.ch.send(JSON.stringify({ event_id: crypto.randomUUID(), ...e }));
  }

  async close() {
    try { if (this.callUrl) await fetch(this.callUrl, { method: "DELETE", headers: { Authorization: "Bearer " + this.secret } }); } catch {}
    try { this.pc?.close(); } catch {}
    this.pc = null; this.ch = null;
  }
}

// judges get their own quota: open the site once with ?judge=CODE (the code is in the submission form)
export function judgeCode(): string {
  try { const q = new URLSearchParams(location.search).get("judge"); if (q) localStorage.setItem("judge", q); return localStorage.getItem("judge") || ""; } catch { return ""; }
}
judgeCode();
export async function startSession(audio: boolean): Promise<SessionInfo> {
  const judge = judgeCode();
  const r = await fetch("/api/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ audio, judge }) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "Live session unavailable");
  return j;
}
