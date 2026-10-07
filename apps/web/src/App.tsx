"use client";
import dynamic from "next/dynamic";
import { useEffect, useRef } from "react";
import { prefersReducedMotion } from "@genesis/motion";
import { EXTINCTIONS, timeToX, xToTime } from "@genesis/domain";
import { advance, clock, get, jump, loadData, select, send, set, triggerExtinction, useApp } from "./store.ts";
import { orchestrator, telemetry } from "./runtime.ts";
import { readLink, writeLink } from "./url.ts";
import { isIntro } from "./journey.ts";
import { Banner, Inspector, Intro, Timeline, TopBar } from "./ui/Panels.tsx";
import { Help, Palette } from "./ui/Dialogs.tsx";
import ListView from "./ui/ListView.tsx";
import Museum from "./ui/Museum.tsx";
import Hud from "./ui/Hud.tsx";
import TreeView from "./tree/TreeView.tsx";

const Globe = dynamic(() => import("./scene/Globe.tsx"), { ssr: false });
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function hasWebGL() { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } }

/** One clock for everything that moves: motion tweens, time playback, frame telemetry. */
function useTicker() {
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const s = get();
      orchestrator.policy.reduced = s.reduced; orchestrator.policy.paused = s.motionPaused;
      orchestrator.tick(Math.min(100, now - last));
      advance(now - last, now);
      telemetry.frame(now);
      last = now;
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

function useKeyboard() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(el?.tagName) || el?.closest?.("dialog")) return;
      const s = get();
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || e.key === "/") { e.preventDefault(); set({ palette: true }); return; }
      if (isIntro(s.view) || e.metaKey || e.ctrlKey || e.altKey || !s.tree || !s.full) return;
      const rows = [...s.full.nodes.values()].sort((a, b) => a.y - b.y).map((n) => n.id);
      const at = s.selected ? rows.indexOf(s.selected) : -1;
      switch (e.key) {
        case " ": e.preventDefault(); set({ playing: !s.playing, motionPaused: false }); break;
        case "ArrowRight": e.preventDefault(); jump(xToTime(Math.min(1, timeToX(clock.t) + (e.shiftKey ? 0.05 : 0.01)))); break;
        case "ArrowLeft": e.preventDefault(); jump(xToTime(Math.max(0, timeToX(clock.t) - (e.shiftKey ? 0.05 : 0.01)))); break;
        case "ArrowDown": if (el?.closest?.(".tree") || s.selected) { e.preventDefault(); select(rows[Math.min(rows.length - 1, at + 1)]); } break;
        case "ArrowUp": if (el?.closest?.(".tree") || s.selected) { e.preventDefault(); select(rows[Math.max(0, at - 1)]); } break;
        case "Backspace": { const p = s.selected ? s.tree.byId.get(s.selected)?.parent : null; if (p) { e.preventDefault(); select(p); } break; }
        case "e": case "E": { const i = EXTINCTIONS.findIndex((x) => x.id === s.extinction?.id); triggerExtinction(EXTINCTIONS[(i + 1) % EXTINCTIONS.length].id); break; }
        case "l": case "L": set({ listView: !s.listView }); break;
        case "m": case "M": set({ reduced: !s.reduced }); break;
        case "p": case "P": set({ motionPaused: !s.motionPaused, playing: false }); break;
        case "?": set({ help: true }); break;
        case "Escape": if (s.kiosk.on) set((x) => ({ kiosk: { ...x.kiosk, on: false } })); else { set({ extinction: null }); select(null); } break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

function useDeepLink() {
  const ready = useApp((s) => s.bundle !== null);
  const applied = useRef(false);
  useEffect(() => {
    if (!ready || applied.current) return;
    applied.current = true;
    const l = readLink(location.search);
    if (l.rm) set({ reduced: true });
    if (l.view) set({ listView: true });
    if (l.idle) set((s) => ({ kiosk: { ...s.kiosk, idleMs: l.idle! } }));
    if (l.kiosk) set((s) => ({ kiosk: { ...s.kiosk, on: true } }));
    if (l.x) triggerExtinction(l.x, l.xf);
    else if (l.sel) select(l.sel);
    else if (l.enter || l.t !== undefined) send({ type: "ENTER" });
    if (l.t !== undefined && !l.x) jump(l.t);
    let last = "";
    setInterval(() => {
      const s = get();
      if (isIntro(s.view)) return;
      const link = writeLink({ t: s.playing ? undefined : s.time, sel: s.view === "focus" ? s.selected ?? undefined : undefined, x: s.view === "extinction" ? s.extinction?.id : undefined,
        view: s.listView ? "list" : undefined, rm: s.reduced || undefined, kiosk: s.kiosk.on || undefined }) || "?enter=1";
      if (link !== last) { last = link; history.replaceState(null, "", link); }
    }, 400);
  }, [ready]);
}

export default function App() {
  const view = useApp((s) => s.view);
  const listView = useApp((s) => s.listView);
  const webgl = useApp((s) => s.webgl);
  const load = useApp((s) => s.load);
  const announce = useApp((s) => s.announce);
  const reduced = useApp((s) => s.reduced);
  const kiosk = useApp((s) => s.kiosk.on);
  useTicker();
  useKeyboard();
  useDeepLink();
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    set({ reduced: prefersReducedMotion() || readLink(location.search).rm === true, webgl: hasWebGL() ? "ok" : "unsupported" });
    const onChange = () => set({ reduced: mq.matches });
    mq.addEventListener("change", onChange);
    telemetry.start();
    loadData();
    // offline cache for the museum kiosk (and anyone on a bad connection)
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register(`${base}/sw.js`, { scope: `${base}/` }).catch(() => {});
    (window as unknown as { __genesis: unknown }).__genesis = { state: get, telemetry: () => telemetry.s, clock };
    return () => mq.removeEventListener("change", onChange);
  }, []);
  useEffect(() => { document.documentElement.dataset.reduced = reduced ? "1" : "0"; }, [reduced]);
  const intro = isIntro(view);
  return (
    <div className={`app view-${view} ${intro ? "is-intro" : "is-sandbox"} ${kiosk ? "is-kiosk" : ""}`}>
      <a className="skip" href="#main-panels">Skip to the panels</a>
      {webgl !== "unsupported" ? <div className="globe-wrap" aria-hidden><Globe /></div> : null}
      <div className="sr-only" role="status" aria-live="polite">{announce}</div>
      {load.status === "error" ? <div className="banner warn" role="alert">Could not load the data: {load.message}. <button onClick={() => loadData()}>Retry</button></div> : null}
      <Intro />
      <div className="tree-wrap" hidden={listView && !intro}><TreeView /></div>
      {!intro ? (
        <>
          <TopBar />
          <Banner />
          <div id="main-panels" className="panels">
            {listView || webgl !== "ok" ? <ListView /> : null}
            <Inspector />
          </div>
          <Timeline />
          <Hud />
        </>
      ) : null}
      <Museum />
      <Palette />
      <Help />
    </div>
  );
}
