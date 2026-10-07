"use client";
// Museum (kiosk) mode: plays a structured scene script. Visitor input pauses it; it resumes after a quiet period; a step that cannot
// be shown is skipped and logged instead of freezing the screen. The page is cached by a service worker, so it survives going offline.
import { useEffect, useRef, useState } from "react";
import { kioskStart, kioskTick, type SceneScript, type SceneStep } from "@genesis/domain";
import { get, jump, select, set, triggerExtinction, useApp } from "../store.ts";

export default function Museum() {
  const on = useApp((s) => s.kiosk.on);
  const tour = useApp((s) => s.bundle?.tours[0] ?? null);
  const k = useApp((s) => s.kiosk);
  const shown = useRef<number>(-1);
  const [, force] = useState(0);
  useEffect(() => {
    if (!on || !tour) return;
    let input = false;
    const touch = () => { input = true; };
    window.addEventListener("pointerdown", touch); window.addEventListener("keydown", touch);
    let lastT = performance.now();
    (window as unknown as { __genesisBreak: () => void }).__genesisBreak = () => set((x) => ({ kiosk: { ...x.kiosk, breakNext: true } })); // e2e hook, same as the failure-lab item
    const ok = (st: SceneStep) => {
      const s = get();
      if (s.kiosk.breakNext) { set((x) => ({ kiosk: { ...x.kiosk, breakNext: false } })); return false; } // failure lab
      return !st.focus || !!s.tree?.byId.has(st.focus);
    };
    const iv = setInterval(() => {
      const now = performance.now(), dt = now - lastT; lastT = now;
      const s = get();
      const next = kioskTick(s.kiosk.state, tour as SceneScript, dt, input, s.kiosk.idleMs, ok);
      input = false;
      if (next.step !== shown.current && next.playing && next.elapsed > 0) { shown.current = next.step; show(tour.steps[next.step]); }
      set((x) => ({ kiosk: { ...x.kiosk, state: next } }));
      force((n) => n + 1);
    }, 100);
    return () => { clearInterval(iv); window.removeEventListener("pointerdown", touch); window.removeEventListener("keydown", touch); };
  }, [on, tour]);
  if (!on || !tour) return null;
  const st = tour.steps[k.state.step];
  return (
    <div className="museum" role="region" aria-label="Museum tour" aria-live="polite">
      <p className="kicker">Museum mode · {tour.title} · step {k.state.step + 1} of {tour.steps.length}{k.state.playing ? "" : ` · paused (resumes after ${Math.round(k.idleMs / 1000)} s without input)`}</p>
      <p className="caption">{st.caption}</p>
      <progress max={st.holdMs} value={k.state.playing ? k.state.elapsed : 0} aria-label="Step progress" />
      {k.state.errors ? <p className="muted small">Recovered from {k.state.errors} failed step{k.state.errors > 1 ? "s" : ""}: {k.state.log.filter((l) => l.startsWith("skipped")).join(", ")}</p> : null}
      <button onClick={() => set((s) => ({ kiosk: { ...s.kiosk, on: false, state: kioskStart() } }))}>Exit museum mode</button>
    </div>
  );
}

function show(st: SceneStep) {
  if (st.extinction) { triggerExtinction(st.extinction); return; }
  set({ extinction: null });
  jump(st.at);
  if (st.focus) select(st.focus); else select(null);
}
