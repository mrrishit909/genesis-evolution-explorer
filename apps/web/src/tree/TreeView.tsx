"use client";
// The time-tree. One frame loop reads the store, the orchestrator's viewport tween and the extinction sequence, builds the frame
// model, and hands it to whichever renderer suits the number of visible branches: SVG (labels, focusable), Canvas, or WebGL.
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { EXTINCTIONS, TIMESCALE, layout, lineage, descendants, lostAt, timeToX, xToTime, ago } from "@genesis/domain";
import { clock, get, select, set, useApp, extinctionElapsed } from "../store.ts";
import { orchestrator, telemetry } from "../runtime.ts";
import { extinctionPhase } from "../journey.ts";
import { frameModel, pickRenderer, TONE, type Branch, type Viewport } from "./model.ts";

const PAD = { l: 8, r: 150, t: 26, b: 10 };

function targetViewport(): Viewport {
  const s = get();
  const src = s.stress ?? (s.tree && s.full ? { tree: s.tree, layout: s.full } : null);
  if (!src) return [0, 1, -1, 10];
  const all: Viewport = [0, 1.002, -1, src.layout.leaves];
  if (s.stress) return all;
  if ((s.view === "focus") && s.selected && s.tree) {
    const ids = [...lineage(s.tree, s.selected), ...descendants(s.tree, s.selected)].map((t) => t.id);
    const ys = ids.map((id) => src.layout.nodes.get(id)!.y);
    // start the view a few ancestors back, so the selection is seen against the radiation it came from
    const line = lineage(s.tree, s.selected);
    const anchor = src.layout.nodes.get(line[Math.max(0, line.length - 5)].id)!;
    const y0 = Math.min(...ys) - 1.5, y1 = Math.max(...ys) + 1.5;
    return [Math.max(0, anchor.xFirstOld - 0.04), 1.002, y0, Math.max(y1, y0 + 8)];
  }
  if (s.view === "extinction" && s.extinction) {
    const e = EXTINCTIONS.find((x) => x.id === s.extinction!.id)!;
    return [Math.max(0, timeToX(e.age[1] * 6 + 200)), 1.002, -1, src.layout.leaves];
  }
  if (s.view.startsWith("intro")) return [0, 1.002, -1, src.layout.leaves];
  return all;
}

export default function TreeView() {
  const ready = useApp((s) => s.load.status === "ready" || s.bundle !== null);
  const view = useApp((s) => s.view);
  const selected = useApp((s) => s.selected);
  const stress = useApp((s) => s.stress);
  const extinction = useApp((s) => s.extinction);
  const reduced = useApp((s) => s.reduced);
  const tree = useApp((s) => s.tree), full = useApp((s) => s.full);
  const box = useRef<HTMLDivElement>(null);
  const canvas2d = useRef<HTMLCanvasElement>(null);
  const glCanvas = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState<{ branches: Branch[]; vp: Viewport; w: number; h: number; renderer: "svg" | "canvas" | "webgl"; xt: number; phase: string }>({ branches: [], vp: [0, 1, -1, 10], w: 800, h: 500, renderer: "svg", xt: 0, phase: "before" });
  const event = useMemo(() => (extinction ? EXTINCTIONS.find((e) => e.id === extinction.id) ?? null : null), [extinction]);
  const after = useMemo(() => (event && tree ? layout(tree, { exclude: new Set(lostAt(tree, event).map((t) => t.id)) }) : null), [event, tree]);

  // viewport target follows the view (tweened; instant with reduced motion)
  useEffect(() => {
    const t = targetViewport();
    if (!orchestrator.get("vp")) orchestrator.set("vp", t); else orchestrator.to("vp", t, view === "extinction" ? 1400 : 1100);
  }, [view, selected, stress, ready, extinction]);

  // WebGL renderer for very large trees (built once per stress layout)
  const gl = useRef<{ r: THREE.WebGLRenderer; scene: THREE.Scene; cam: THREE.OrthographicCamera; mat: THREE.ShaderMaterial } | null>(null);
  useEffect(() => {
    if (!stress || !glCanvas.current) return;
    let r: THREE.WebGLRenderer;
    try { r = new THREE.WebGLRenderer({ canvas: glCanvas.current, antialias: false, preserveDrawingBuffer: true }); } catch { return; }
    const L = stress.layout, n = L.nodes.size;
    const pos = new Float32Array(n * 4 * 3), col = new Float32Array(n * 4 * 3);
    let k = 0;
    const c1 = new THREE.Color(TONE.extant), c2 = new THREE.Color(TONE.extinct);
    for (const nd of L.nodes.values()) {
      const par = nd.parent ? L.nodes.get(nd.parent) : null;
      const c = stress.tree.byId.get(nd.id)!.last ? c2 : c1;
      const seg = [[nd.x0, nd.y, nd.x1, nd.y], [nd.x0, par ? par.y : nd.y, nd.x0, nd.y]];
      for (const [a, b, cc, d] of seg) { pos.set([a, b, 0, cc, d, 0], k * 6); col.set([c.r, c.g, c.b, c.r, c.g, c.b], k * 6); k++; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uXt: { value: 1 } }, transparent: true,
      vertexShader: "attribute vec3 color; varying vec3 vC; varying float vX; void main(){ vC = color; vX = position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform float uXt; varying vec3 vC; varying float vX; void main(){ if (vX > uXt) discard; gl_FragColor = vec4(vC, 0.75); }",
    });
    const scene = new THREE.Scene(); scene.add(new THREE.LineSegments(g, mat));
    const cam = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);
    r.setClearColor("#07090d");
    gl.current = { r, scene, cam, mat };
    return () => { r.dispose(); g.dispose(); mat.dispose(); gl.current = null; };
  }, [stress]);

  // the frame loop
  useEffect(() => {
    let raf = 0, last = 0, lastSig = "";
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const s = get();
      const el = box.current;
      if (!el || (!s.tree && !s.stress)) return;
      const vp = (orchestrator.get("vp") ?? targetViewport()) as Viewport;
      const w = el.clientWidth, h = el.clientHeight;
      const ex = s.extinction ? extinctionPhase(extinctionElapsed(s.extinction), s.reduced) : { phase: "before", f: 0 };
      const xt = timeToX(clock.t);
      let branches: Branch[];
      if (s.stress) {
        const L = s.stress.layout;
        let visible = 0;
        for (const nd of L.nodes.values()) if (nd.y >= vp[2] && nd.y <= vp[3] && nd.x0 <= vp[1] && nd.x1 >= vp[0] && nd.xFirstOld <= xt) visible++;
        const renderer = pickRenderer(visible);
        branches = renderer === "webgl" ? [] : frameModel({ tree: s.stress.tree, full: L, after: null, collapse: 0, event: null, time: clock.t, selected: null, vp });
        if (renderer === "webgl" && gl.current) {
          const g = gl.current;
          g.r.setSize(w, h, false);
          g.cam.left = vp[0]; g.cam.right = vp[1]; g.cam.top = vp[2]; g.cam.bottom = vp[3]; g.cam.updateProjectionMatrix();
          g.mat.uniforms.uXt.value = xt;
          g.r.render(g.scene, g.cam);
        }
        if (renderer !== s.renderer) set({ renderer });
        if (renderer === "canvas") draw2d(canvas2d.current, branches, vp, w, h, xt);
        if (now - last > 66 || renderer !== frame.renderer) { last = now; setFrame({ branches: renderer === "svg" ? branches : [], vp, w, h, renderer, xt, phase: ex.phase }); }
        telemetry.sample(undefined, visible);
        return;
      }
      branches = frameModel({ tree: s.tree!, full: s.full!, after, collapse: ex.f, event, time: clock.t, selected: s.selected, vp });
      const renderer = pickRenderer(branches.length);
      if (renderer !== s.renderer) set({ renderer });
      if (renderer === "canvas") draw2d(canvas2d.current, branches, vp, w, h, xt);
      // re-render only when something visible changed (time, viewport, size, selection, sequence)
      const sig = `${clock.t.toFixed(4)}|${vp.map((v) => v.toFixed(4)).join()}|${w}x${h}|${s.selected}|${ex.f.toFixed(3)}|${branches.length}`;
      if (sig !== lastSig) { lastSig = sig; setFrame({ branches, vp, w, h, renderer, xt, phase: ex.phase }); }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [after, event]); // eslint-disable-line react-hooks/exhaustive-deps

  // wheel zoom and drag pan (both written to the orchestrator so tweens and the user never fight)
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let drag: { x: number; y: number } | null = null;
    const vpNow = () => (orchestrator.get("vp") ?? targetViewport()) as Viewport;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const [a, b, c, d] = vpNow(), r = el.getBoundingClientRect();
      const fx = (e.clientX - r.left - PAD.l) / Math.max(1, r.width - PAD.l - PAD.r), fy = (e.clientY - r.top - PAD.t) / Math.max(1, r.height - PAD.t - PAD.b);
      const k = Math.exp(e.deltaY * 0.0015);
      const cx = a + (b - a) * fx, cy = c + (d - c) * fy;
      orchestrator.set("vp", e.shiftKey ? [cx - (cx - a) * k, cx + (b - cx) * k, c, d] : [a, b, cy - (cy - c) * k, cy + (d - cy) * k]);
    };
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY }; };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      const [a, b, c, d] = vpNow(), r = el.getBoundingClientRect();
      const dx = ((e.clientX - drag.x) / r.width) * (b - a), dy = ((e.clientY - drag.y) / r.height) * (d - c);
      drag = { x: e.clientX, y: e.clientY };
      if (Math.abs(dx) + Math.abs(dy) > 0) orchestrator.set("vp", [a - dx, b - dx, c - dy, d - dy]);
    };
    const up = () => { drag = null; };
    el.addEventListener("wheel", wheel, { passive: false }); el.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    return () => { el.removeEventListener("wheel", wheel); el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, []);

  const { branches, vp, w, h, renderer, xt } = frame;
  const sx = (x: number) => PAD.l + ((x - vp[0]) / (vp[1] - vp[0])) * (w - PAD.l - PAD.r);
  const sy = (y: number) => PAD.t + ((y - vp[2]) / (vp[3] - vp[2])) * (h - PAD.t - PAD.b);
  const rowH = (h - PAD.t - PAD.b) / Math.max(1, vp[3] - vp[2]);
  const periods = TIMESCALE.filter((u) => u.level === (vp[0] > 0.3 ? "period" : "eon"));

  // canvas/webgl click -> nearest branch row (CPU picking is enough for one row per taxon)
  const onCanvasClick = (e: React.MouseEvent) => {
    if (renderer === "svg") return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const y = vp[2] + ((e.clientY - r.top - PAD.t) / (h - PAD.t - PAD.b)) * (vp[3] - vp[2]);
    const s = get();
    const L = s.stress?.layout ?? s.full;
    if (!L) return;
    let best: string | null = null, bd = 0.6;
    for (const nd of L.nodes.values()) { const d = Math.abs(nd.y - y); if (d < bd) { bd = d; best = nd.id; } }
    if (best && !s.stress) select(best);
  };

  if (!ready) return <div className="tree loading-tree" ref={box}>Loading the tree…</div>;
  return (
    <div className={`tree renderer-${renderer}`} ref={box} onClick={onCanvasClick} data-renderer={renderer}>
      <canvas ref={glCanvas} className="tree-gl" aria-hidden style={{ display: renderer === "webgl" ? "block" : "none" }} />
      <canvas ref={canvas2d} className="tree-2d" aria-hidden style={{ display: renderer === "canvas" ? "block" : "none" }} />
      <svg className="tree-svg" width={w} height={h} role="group" aria-label={`Time tree, ${branches.length} lineages shown, ${ago(xToTime(Math.min(1, xt)))}`}>
        <g className="periods" aria-hidden>
          {periods.map((u) => { const a = sx(timeToX(u.start)), b = sx(timeToX(u.end)); if (b < 0 || a > w) return null; return <g key={u.name}><rect x={a} y={0} width={Math.max(0, b - a)} height={18} className={`band band-${u.name}`} /><text x={(a + b) / 2} y={13} textAnchor="middle">{b - a > 48 ? u.name : ""}</text></g>; })}
        </g>
        {renderer === "svg" ? branches.map((b) => (
          <g key={b.id} className={`branch tone-${b.tone}`} style={{ opacity: b.alpha }} role="button" tabIndex={0} aria-label={b.aria} aria-pressed={get().selected === b.id}
            data-id={b.id} onClick={(e) => { e.stopPropagation(); select(b.id); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(b.id); } }}>
            {b.py !== null ? <line x1={sx(b.x0)} x2={sx(b.x0)} y1={sy(b.py)} y2={sy(b.y)} className="link" /> : null}
            <line x1={sx(b.r0)} x2={sx(Math.max(b.r0, b.r1))} y1={sy(b.y)} y2={sy(b.y)} className="range" />
            <line x1={sx(b.x0)} x2={sx(b.x1)} y1={sy(b.y)} y2={sy(b.y)} className="bar" stroke={TONE[b.tone]} />
            {rowH > 9 ? (b.leaf ? <text x={sx(b.x1) + 5} y={sy(b.y) + 4} className="label">{b.label}</text> : <text x={sx(b.x0) + 4} y={sy(b.y) - 4} className="label inner">{b.label}</text>) : null}
            <rect x={sx(b.r0) - 2} y={sy(b.y) - Math.max(5, rowH / 2)} width={Math.max(12, sx(b.x1) - sx(b.r0) + 4)} height={Math.max(10, rowH)} className="hit" />
          </g>
        )) : null}
        <line x1={sx(xt)} x2={sx(xt)} y1={18} y2={h} className="now-line" aria-hidden />
      </svg>
    </div>
  );
}

function draw2d(c: HTMLCanvasElement | null, branches: Branch[], vp: Viewport, w: number, h: number, xt: number) {
  if (!c) return;
  const dpr = Math.min(2, devicePixelRatio || 1);
  if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
  const g = c.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const sx = (x: number) => PAD.l + ((x - vp[0]) / (vp[1] - vp[0])) * (w - PAD.l - PAD.r);
  const sy = (y: number) => PAD.t + ((y - vp[2]) / (vp[3] - vp[2])) * (h - PAD.t - PAD.b);
  g.lineWidth = 1;
  for (const b of branches) {
    g.globalAlpha = b.alpha * 0.8;
    g.strokeStyle = TONE[b.tone];
    g.beginPath();
    if (b.py !== null) { g.moveTo(sx(b.x0), sy(b.py)); g.lineTo(sx(b.x0), sy(b.y)); }
    g.moveTo(sx(b.x0), sy(b.y)); g.lineTo(sx(Math.min(b.x1, xt)), sy(b.y));
    g.stroke();
  }
  g.globalAlpha = 1;
}
