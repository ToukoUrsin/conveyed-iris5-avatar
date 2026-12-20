import type { Line, Signed, Tick } from "./lib/meter";
export type Run = {
  id: string; title: string; where: string; video: string; poster?: string;
  inset: { x: number; y: number; w: number; h: number };   // fraction of the frame
  length: number; said: Line[]; signed: Signed[]; ticks: Tick[];
  recorded: string; notes: string[]; sources: { label: string; url: string }[];
};
export async function loadRuns(): Promise<Run[]> {
  const r = await fetch("/media/runs.json", { cache: "no-cache" });
  if (!r.ok) return [];
  return r.json();
}
