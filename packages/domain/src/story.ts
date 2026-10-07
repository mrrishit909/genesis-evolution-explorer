// Museum mode: guided tours are structured scene scripts (data, not code), played by a deterministic kiosk player that resumes
// after visitors stop touching it and skips a step that fails instead of freezing the exhibit.
import { TAXA } from "./data.ts";

export interface SceneStep {
  id: string;
  at: number;                 // time to show, Ma
  focus?: string;             // taxon to focus
  extinction?: string;        // extinction event to play
  caption: string;
  holdMs: number;
}
export interface SceneScript { slug: string; title: string; steps: SceneStep[] }

export const TOUR_DINOSAURS_TO_BIRDS: SceneScript = {
  slug: "dinosaurs-to-birds",
  title: "From the first cells to a sparrow",
  steps: [
    { id: "barren", at: 4500, caption: "4.5 billion years ago: a molten, barren Earth. No life yet.", holdMs: 6000 },
    { id: "life", at: 3400, focus: "life", caption: "By 3.48 billion years ago, microbial mats leave the oldest widely accepted fossils.", holdMs: 6000 },
    { id: "animals", at: 540, focus: "metazoa", caption: "Animals appear before the Cambrian; within a few million years most body plans are in the record.", holdMs: 6000 },
    { id: "dinosaurs", at: 150, focus: "dinosauria", caption: "The Jurassic: dinosaurs dominate on land, pterosaurs in the air.", holdMs: 6000 },
    { id: "theropods", at: 150, focus: "archaeopteryx", caption: "Theropods: one branch of them leads to Archaeopteryx and the birds.", holdMs: 7000 },
    { id: "kpg", at: 66.0, extinction: "k-pg", caption: "66 million years ago: the K-Pg impact. Every non-avian dinosaur lineage ends; crown birds survive.", holdMs: 9000 },
    { id: "sparrow", at: 0, focus: "passer_domesticus", caption: "A house sparrow today: its ancestry runs back through the theropods to the first cells.", holdMs: 8000 },
  ],
};

export function validateScript(s: unknown): string[] {
  const e: string[] = [];
  const x = s as Partial<SceneScript>;
  if (!x || typeof x !== "object") return ["script must be an object"];
  if (typeof x.slug !== "string" || !/^[a-z0-9-]{3,60}$/.test(x.slug)) e.push("slug: 3-60 lowercase letters, digits or dashes");
  if (typeof x.title !== "string" || !x.title.trim() || x.title.length > 120) e.push("title: 1-120 characters");
  if (!Array.isArray(x.steps) || x.steps.length < 1 || x.steps.length > 50) { e.push("steps: 1-50 steps"); return e; }
  const ids = new Set(TAXA.map((t) => t.id));
  x.steps.forEach((st, i) => {
    if (typeof st.at !== "number" || st.at < 0 || st.at > 4567) e.push(`steps[${i}].at: 0-4567 Ma`);
    if (st.focus !== undefined && !ids.has(st.focus)) e.push(`steps[${i}].focus: unknown taxon ${st.focus}`);
    if (typeof st.caption !== "string" || !st.caption.trim() || st.caption.length > 280) e.push(`steps[${i}].caption: 1-280 characters`);
    if (typeof st.holdMs !== "number" || st.holdMs < 1000 || st.holdMs > 60000) e.push(`steps[${i}].holdMs: 1000-60000`);
  });
  return e;
}

export interface KioskState { step: number; elapsed: number; idle: number; playing: boolean; errors: number; log: string[] }
export const kioskStart = (): KioskState => ({ step: 0, elapsed: 0, idle: 0, playing: true, errors: 0, log: [] });

/**
 * Advance the kiosk by dtMs. A visitor touch pauses autoplay; after idleMs without input it resumes from the current step.
 * `ok(step)` says whether a step can be shown (its data loaded); a failing step is logged and skipped, never retried in a loop.
 */
export function kioskTick(s: KioskState, script: SceneScript, dtMs: number, input: boolean, idleMs: number, ok: (st: SceneStep) => boolean): KioskState {
  const n = { ...s, log: s.log };
  if (input) return { ...n, playing: false, idle: 0 };
  if (!n.playing) { n.idle += dtMs; if (n.idle >= idleMs) { n.playing = true; n.elapsed = 0; n.log = [...n.log, `resumed at ${script.steps[n.step].id}`]; } return n; }
  const st = script.steps[n.step];
  if (n.elapsed === 0 && !ok(st)) {
    n.errors++; n.log = [...n.log, `skipped ${st.id}`];
    return { ...n, step: (n.step + 1) % script.steps.length, elapsed: 0 };
  }
  n.elapsed += dtMs;
  if (n.elapsed >= st.holdMs) return { ...n, step: (n.step + 1) % script.steps.length, elapsed: 0 };
  return n;
}
