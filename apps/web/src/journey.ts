// View states and the extinction sequence as deterministic machines (packages/motion). The store asks which view follows an event;
// the scene and the tree animate toward that view's targets. Reduced motion changes how fast, never where.
import { transition, type MachineDef } from "@genesis/motion";

export type View = "intro0" | "intro1" | "intro2" | "intro3" | "explore" | "focus" | "extinction" | "museum";
export type JourneyEvent = { type: "CHAPTER"; n: number } | { type: "ENTER" } | { type: "SELECT" } | { type: "CLEAR" } | { type: "EXTINCT" } | { type: "BACK" } | { type: "MUSEUM" } | { type: "EXIT_MUSEUM" };

const intro = (n: number): View => (["intro0", "intro1", "intro2", "intro3"] as const)[Math.max(0, Math.min(3, n))];
const inIntro = { on: { CHAPTER: (e: { n: number }) => intro(e.n), ENTER: "explore" as View, SELECT: "focus" as View, EXTINCT: "extinction" as View, MUSEUM: "museum" as View } };

export const journey: MachineDef<View, JourneyEvent> = {
  initial: "intro0",
  states: {
    intro0: inIntro, intro1: inIntro, intro2: inIntro, intro3: inIntro,
    explore: { on: { SELECT: "focus", EXTINCT: "extinction", MUSEUM: "museum", CHAPTER: (e) => intro(e.n) } },
    focus: { on: { SELECT: "focus", CLEAR: "explore", BACK: "explore", EXTINCT: "extinction", MUSEUM: "museum" } },
    extinction: { on: { SELECT: "focus", CLEAR: "explore", BACK: "explore", EXTINCT: "extinction", MUSEUM: "museum" } },
    museum: { on: { EXIT_MUSEUM: "explore" } },
  },
};
export const next = (v: View, e: JourneyEvent) => transition(journey, v, e);
export const isIntro = (v: View) => v.startsWith("intro");

/** The extinction sequence: before -> impact -> collapse -> aftermath. Durations in ms; reduced motion goes straight to aftermath. */
export type ExtinctionPhase = "before" | "impact" | "collapse" | "aftermath";
export const EXTINCTION_MS = { impact: 1600, collapse: 3200 };
export function extinctionPhase(elapsedMs: number, reduced: boolean): { phase: ExtinctionPhase; f: number } {
  if (reduced) return { phase: "aftermath", f: 1 };
  if (elapsedMs < 0) return { phase: "before", f: 0 };
  if (elapsedMs < EXTINCTION_MS.impact) return { phase: "impact", f: 0 };
  const c = (elapsedMs - EXTINCTION_MS.impact) / EXTINCTION_MS.collapse;
  return c < 1 ? { phase: "collapse", f: c } : { phase: "aftermath", f: 1 };
}
