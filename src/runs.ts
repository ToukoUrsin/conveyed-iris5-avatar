import type { Line, Signed, Tick } from "./lib/meter";
export type Run = {
  id: string; title: string; where: string; video: string; poster: string;
  box: { x: number; y: number; w: number; h: number };   // the interpreter, as a fraction of the frame
  length: number; said: Line[]; signed: Signed[]; ticks: Tick[];
  clip?: { text: string; video: string };                // the official's words signed by the avatar
  about: string; credit: string; recorded: string;
  labels?: { said: string; signed: string };             // when the signer is the speaker, not an interpreter
};
export async function loadRuns(): Promise<Run[]> {
  const r = await fetch("/media/runs.json", { cache: "no-cache" });
  return r.ok ? r.json() : [];
}
