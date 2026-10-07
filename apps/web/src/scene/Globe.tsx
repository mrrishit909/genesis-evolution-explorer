"use client";
// The globe at the current time: a surface that morphs from molten to ocean world to drifting continents (SIMPLIFIED blocks, not a
// plate model), fossil occurrences (SYNTHETIC) at their positions for that time, and the Chicxulub impact during the K-Pg sequence.
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BLOCKS, RECON_LIMIT_MA, blockAt, descendants, paleoPosition, surfaceStage } from "@genesis/domain";
import { shortestAngle } from "@genesis/motion";
import { clock, get, set, useApp } from "../store.ts";
import { orchestrator, telemetry } from "../runtime.ts";
import { extinctionPhase } from "../journey.ts";

const CHICXULUB: [number, number] = [-89.5, 21.4]; // present-day lon, lat of the crater (Yucatán)
const W = 1024, H = 512;

function toVec(lon: number, lat: number, r: number) {
  const phi = (lon * Math.PI) / 180, th = (lat * Math.PI) / 180;
  // three's SphereGeometry: u = 0 at lon -180 on -x; lon 0 faces +x; lon +90 faces -z
  return new THREE.Vector3(r * Math.cos(th) * Math.cos(phi), r * Math.sin(th), -r * Math.cos(th) * Math.sin(phi));
}

function paint(ctx: CanvasRenderingContext2D, ma: number) {
  const st = surfaceStage(ma);
  const ocean = `rgb(${Math.round(150 * st.molten + 18 * (1 - st.molten))},${Math.round(40 * st.molten + 52 * (1 - st.molten))},${Math.round(20 * st.molten + 92 * (1 - st.molten))})`;
  ctx.fillStyle = ocean; ctx.fillRect(0, 0, W, H);
  if (st.molten > 0.05) { // cooling crust: dark plates over a glowing surface
    ctx.fillStyle = `rgba(40,30,30,${0.6 * (1 - st.molten) + 0.25})`;
    for (let i = 0; i < 60; i++) { const x = ((i * 137.5) % 360) / 360 * W, y = ((i * 71.3) % 160 + 10) / 180 * H; ctx.beginPath(); ctx.ellipse(x, y, 30, 14, i, 0, Math.PI * 2); ctx.fill(); }
  }
  if (st.land > 0) {
    const green = ma < 470 ? Math.min(1, (470 - ma) / 120) : 0; // land plants from about 470 Ma
    ctx.fillStyle = `rgba(${Math.round(150 - 60 * green)},${Math.round(130 + 20 * green)},${Math.round(95 - 30 * green)},${0.35 + 0.65 * st.land})`;
    const at = Math.min(ma, RECON_LIMIT_MA);
    for (const b of BLOCKS) {
      const [lon, lat] = blockAt(b, at), scale = ma > RECON_LIMIT_MA ? 0.6 + 0.4 * st.land : 1;
      for (const dx of [-W, 0, W]) { ctx.beginPath(); ctx.ellipse(((lon + 180) / 360) * W + dx, ((90 - lat) / 180) * H, (b.rx / 360) * W * scale, (b.ry / 180) * H * scale, 0, 0, Math.PI * 2); ctx.fill(); }
    }
  }
}

function Earth() {
  const tex = useMemo(() => {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return { c, ctx: c.getContext("2d")!, t };
  }, []);
  const last = useRef(-1);
  useFrame(() => {
    const ma = clock.t;
    if (Math.abs(ma - last.current) < Math.max(0.05, ma * 0.002)) return;
    last.current = ma;
    paint(tex.ctx, ma); tex.t.needsUpdate = true;
  });
  return <mesh><sphereGeometry args={[1, 96, 48]} /><meshStandardMaterial map={tex.t} roughness={0.9} /></mesh>;
}

function Fossils() {
  const fossils = useApp((s) => s.fossils);
  const selected = useApp((s) => s.selected);
  const tree = useApp((s) => s.tree);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(Math.max(1, fossils.length) * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(Math.max(1, fossils.length) * 3), 3));
    return g;
  }, [fossils]);
  const focus = useMemo(() => (selected && tree ? new Set([selected, ...descendants(tree, selected).map((t) => t.id)]) : null), [selected, tree]);
  const last = useRef("");
  useFrame(() => {
    const ma = clock.t, key = `${ma.toFixed(2)}:${selected}`;
    if (key === last.current) return;
    last.current = key;
    const w = Math.max(1, ma * 0.08), pos = geo.getAttribute("position") as THREE.BufferAttribute, col = geo.getAttribute("color") as THREE.BufferAttribute;
    let n = 0;
    for (const f of fossils) {
      if (f.maxAge < ma - w || f.minAge > ma + w) continue;
      const [lon, lat] = paleoPosition(f.lon, f.lat, Math.min(ma, RECON_LIMIT_MA));
      const v = toVec(lon, lat, 1.012);
      pos.setXYZ(n, v.x, v.y, v.z);
      const hi = focus?.has(f.taxon);
      col.setXYZ(n, hi ? 1 : 0.95, hi ? 1 : 0.8, hi ? 1 : 0.45);
      n++;
    }
    geo.setDrawRange(0, n); pos.needsUpdate = true; col.needsUpdate = true;
  });
  return <points geometry={geo}><pointsMaterial size={focus ? 0.05 : 0.04} vertexColors transparent opacity={0.95} depthWrite={false} /></points>;
}

function Impact() {
  const ring = useRef<THREE.Mesh>(null);
  const ext = useApp((s) => s.extinction);
  const reduced = useApp((s) => s.reduced);
  const site = useMemo(() => { const [lon, lat] = paleoPosition(CHICXULUB[0], CHICXULUB[1], 66); return toVec(lon, lat, 1.002); }, []);
  useFrame(() => {
    const m = ring.current;
    if (!m) return;
    const kpg = ext?.id === "k-pg";
    m.visible = !!kpg;
    if (!kpg) return;
    const { phase } = extinctionPhase(orchestrator.now - ext!.startedAt, reduced);
    const f = reduced ? 1 : Math.min(1, (orchestrator.now - ext!.startedAt) / 1600);
    m.scale.setScalar(0.01 + 0.09 * f);
    (m.material as THREE.MeshBasicMaterial).opacity = phase === "impact" ? 0.9 : 0.5;
    m.position.copy(site); m.lookAt(site.clone().multiplyScalar(2));
  });
  return <mesh ref={ring} visible={false}><ringGeometry args={[0.8, 1, 64]} /><meshBasicMaterial color="#ff8a5a" transparent side={THREE.DoubleSide} /></mesh>;
}

function Rig() {
  const { camera, gl } = useThree();
  const lastKey = useRef("");
  useEffect(() => {
    const el = gl.domElement;
    let d: { x: number; y: number } | null = null;
    const down = (e: PointerEvent) => { d = { x: e.clientX, y: e.clientY }; };
    const move = (e: PointerEvent) => { if (!d) return; const c = (orchestrator.get("globe") ?? [3.2, 0, 0.3]) as number[]; orchestrator.set("globe", [c[0], c[1] - (e.clientX - d.x) * 0.006, Math.max(-1.3, Math.min(1.3, c[2] + (e.clientY - d.y) * 0.006))]); d = { x: e.clientX, y: e.clientY }; };
    const up = () => { d = null; };
    el.addEventListener("pointerdown", down); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    return () => { el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [gl]);
  useFrame(() => {
    const s = get();
    // camera target: the focus lineage's fossils at this time, the impact site in the K-Pg view, otherwise a default view
    const key = `${s.view}:${s.selected}:${s.extinction?.id}`;
    if (key !== lastKey.current) {
      lastKey.current = key;
      let lon = -30, lat = 20, dist = s.view.startsWith("intro") ? 2.9 : 3.2;
      if (s.extinction?.id === "k-pg") { [lon, lat] = paleoPosition(CHICXULUB[0], CHICXULUB[1], 66); dist = 2.6; }
      else if (s.selected && s.tree) {
        const ids = new Set([s.selected, ...descendants(s.tree, s.selected).map((t) => t.id)]);
        const fs = s.fossils.filter((f) => ids.has(f.taxon));
        if (fs.length) { lon = fs.reduce((a, f) => a + f.lon, 0) / fs.length; lat = fs.reduce((a, f) => a + f.lat, 0) / fs.length; }
      }
      const az = (lon * Math.PI) / 180 + Math.PI / 2, el = (lat * Math.PI) / 180 * 0.7;
      const cur = orchestrator.get("globe") as number[] | undefined;
      const tgt = [dist, cur ? shortestAngle(cur[1], az) : az, el];
      if (!cur) orchestrator.set("globe", tgt); else orchestrator.to("globe", tgt, 1400);
    }
    const [dist, az, el] = (orchestrator.get("globe") ?? [3.2, 0, 0.3]) as number[];
    camera.position.set(dist * Math.cos(el) * Math.sin(az), dist * Math.sin(el), dist * Math.cos(el) * Math.cos(az));
    camera.lookAt(0, 0, 0);
  });
  return null;
}

function Watch() {
  const { gl } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const lost = (e: Event) => { e.preventDefault(); telemetry.contextLost(); set({ webgl: "lost" }); };
    const restored = () => set({ webgl: "ok" });
    el.addEventListener("webglcontextlost", lost); el.addEventListener("webglcontextrestored", restored);
    requestAnimationFrame(() => telemetry.mark("sceneLoadMs", performance.now()));
    const iv = setInterval(() => { const i = gl.info; telemetry.sample({ calls: i.render.calls, triangles: i.render.triangles, points: i.render.points, geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs?.length ?? 0 }); }, 500);
    return () => { clearInterval(iv); el.removeEventListener("webglcontextlost", lost); el.removeEventListener("webglcontextrestored", restored); };
  }, [gl]);
  return null;
}

export default function Globe() {
  return (
    <Canvas className="globe" aria-hidden dpr={[1, 2]} gl={{ antialias: true, preserveDrawingBuffer: true }} camera={{ fov: 38, position: [0, 0, 3.2] }}
      onCreated={({ gl, scene, camera }) => { gl.setClearColor("#05070c"); const t0 = performance.now(); gl.compile(scene, camera); telemetry.mark("shaderCompileMs", performance.now() - t0); }}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 2, 4]} intensity={1.6} />
      <Watch />
      <Earth />
      <Fossils />
      <Impact />
      <Rig />
    </Canvas>
  );
}
