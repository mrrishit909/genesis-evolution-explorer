// Application state, the source of truth. Animation reads it; nothing in the scene or the tree writes business state except
// through these actions.
import { useSyncExternalStore } from "react";
import { EXTINCTIONS, buildTree, layout, lineage, lostAt, syntheticPhylogeny, timeToX, xToTime, kioskStart, type ExtinctionFact, type Fossil, type KioskState, type Layout, type Tree } from "@genesis/domain";
import { EXTINCTION_MS, next, type JourneyEvent, type View } from "./journey.ts";
import { orchestrator } from "./runtime.ts";
import { makeProvider, withRetry, type Bundle, type DataProvider } from "./provider.ts";

export interface AppState {
  view: View;
  bundle: Bundle | null;
  tree: Tree | null;
  full: Layout | null;
  fossils: Fossil[];
  load: { status: "idle" | "loading" | "ready" | "error"; message?: string };
  feed: { status: "ok" | "down" | "retrying" | "recovered"; attempt: number; waitMs: number; message?: string; source?: "network" | "cache" };
  time: number;           // Ma shown
  playing: boolean;
  rate: number;           // deep-time axis units per second
  selected: string | null;
  viewed: string[];
  extinction: { id: string; startedAt: number; frozenMs?: number } | null;
  stress: { tree: Tree; layout: Layout } | null;
  kiosk: { on: boolean; idleMs: number; state: KioskState; breakNext: boolean };
  listView: boolean;
  reduced: boolean;
  motionPaused: boolean;
  hud: boolean;
  palette: boolean;
  help: boolean;
  webgl: "ok" | "lost" | "unsupported";
  renderer: "svg" | "canvas" | "webgl";
  announce: string;
}

const initial: AppState = {
  view: "intro0", bundle: null, tree: null, full: null, fossils: [], load: { status: "idle" }, feed: { status: "ok", attempt: 0, waitMs: 0 },
  time: 4500, playing: false, rate: 0.02, selected: null, viewed: [], extinction: null, stress: null,
  kiosk: { on: false, idleMs: 20000, state: kioskStart(), breakNext: false }, listView: false, reduced: false, motionPaused: false,
  hud: false, palette: false, help: false, webgl: "ok", renderer: "svg", announce: "",
};

let state: AppState = initial;
const subs = new Set<() => void>();
export const get = () => state;
export function set(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  for (const s of subs) s();
}
export function useApp<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, () => sel(state), () => sel(initial));
}

export const provider: DataProvider = makeProvider();
export function send(e: JourneyEvent) { set((s) => ({ view: next(s.view, e) })); }
export const say = (announce: string) => set({ announce });

/** The time as rendered (advanced per frame while playing); the store's `time` follows it a few times a second. */
export const clock = { t: 4500, lastSync: 0 };
/** Milliseconds into the current extinction sequence (fixed when it was opened frozen). */
export const extinctionElapsed = (e: { startedAt: number; frozenMs?: number }) => e.frozenMs ?? orchestrator.motion - e.startedAt;
export function jump(ma: number) { clock.t = Math.max(0, Math.min(4567, ma)); set({ time: clock.t }); }
/** Advance one frame of playback: toward the present on the deep-time axis. */
export function advance(dtMs: number, nowMs: number) {
  const s = state;
  if (s.playing && !s.motionPaused) {
    clock.t = Math.max(0, xToTime(Math.min(1, timeToX(clock.t) + (s.rate * dtMs) / 1000)));
    if (clock.t <= 0) set({ playing: false, time: 0 });
  }
  if (s.playing && nowMs - clock.lastSync > 100) { clock.lastSync = nowMs; set({ time: clock.t }); }
}

export async function loadData() {
  const first = state.bundle === null;
  set({ load: { status: first ? "loading" : "ready" } });
  try {
    const { bundle, fossils } = await withRetry(() => provider.load(), (attempt, ms, err) => {
      set((s) => ({ feed: { ...s.feed, status: "retrying", attempt, waitMs: ms, message: err.message } }));
      say(`Data service unavailable. Retrying in ${Math.round(ms / 1000)} seconds.`);
    }, first ? 6 : 8);
    const tree = buildTree(bundle.taxa);
    const recovered = state.feed.status === "retrying" || state.feed.status === "down";
    set({ bundle, tree, full: layout(tree), fossils, load: { status: "ready" }, feed: { status: recovered ? "recovered" : "ok", attempt: 0, waitMs: 0 } });
    if (recovered) say(`Data service recovered: ${bundle.taxa.length} taxa and ${fossils.length} occurrences reloaded.`);
  } catch (e) {
    set((s) => ({ load: { status: s.bundle ? "ready" : "error", message: (e as Error).message }, feed: { ...s.feed, status: "down", message: (e as Error).message } }));
    say("Data service is down. Showing the last loaded data.");
  }
}

export function select(id: string | null) {
  if (id === null) { set({ selected: null }); send({ type: "CLEAR" }); return; }
  const t = state.tree?.byId.get(id);
  if (!t || !state.tree) return;
  set((s) => ({ selected: id, viewed: s.viewed.includes(id) ? s.viewed : [...s.viewed, id] }));
  send({ type: "SELECT" });
  const path = lineage(state.tree, id).map((x) => x.common || x.name);
  say(`Selected ${t.name}, ${t.common}. Lineage: ${path.join(", ")}.`);
}

/** Start an extinction sequence, or with `at` (0 = impact, 0..1 = collapse fraction) show one fixed moment of it. The sequence runs on the
 *  motion clock, which holds while motion is paused. */
export function triggerExtinction(id: string, at?: number) {
  const e = EXTINCTIONS.find((x) => x.id === id) ?? state.bundle?.extinctions.find((x) => x.id === id);
  if (!e || !state.tree) return;
  jump(e.age[1] + 0.05);
  const frozenMs = at === undefined ? undefined : at === 0 ? EXTINCTION_MS.impact / 2 : EXTINCTION_MS.impact + Math.max(0, Math.min(1, at)) * EXTINCTION_MS.collapse;
  set({ extinction: { id, startedAt: orchestrator.motion, frozenMs }, playing: false });
  send({ type: "EXTINCT" });
  const lost = lostAt(state.tree, e as ExtinctionFact);
  say(`${e.name} extinction, ${e.age[1]} to ${e.age[0]} million years ago: about ${e.estimatedLossPct}% of species lost. In this tree ${lost.length} lineages end here${lost.length ? `: ${lost.map((t) => t.common).join(", ")}` : ""}.`);
}

export function setStress(on: boolean) {
  if (!on) { set({ stress: null }); return; }
  const tree = buildTree(syntheticPhylogeny(20000));
  set({ stress: { tree, layout: layout(tree) } });
}
