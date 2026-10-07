// What the tree shows in one frame: each branch's row, its extent clipped to the current time, its first-appearance range, and how
// strongly it is drawn (focus lineage bright, siblings receding, lineages lost in an extinction fading as they collapse).
import { blend, lostAt, lineage, descendants, timeToX, type ExtinctionFact, type Layout, type Tree } from "@genesis/domain";

export interface Branch { leaf: boolean; id: string; y: number; py: number | null; x0: number; x1: number; r0: number; r1: number; alpha: number; tone: "extant" | "extinct" | "focus" | "lost"; label: string; aria: string }
export type Viewport = [number, number, number, number]; // x0, x1, y0, y1 in layout units

export interface FrameInput { tree: Tree; full: Layout; after: Layout | null; collapse: number; event: ExtinctionFact | null; time: number; selected: string | null; vp: Viewport }

export function frameModel(f: FrameInput): Branch[] {
  const xt = timeToX(f.time);
  const lost = f.event ? new Set(lostAt(f.tree, f.event).map((t) => t.id)) : new Set<string>();
  const pos = f.after && f.collapse > 0 ? blend(f.full, f.after, f.collapse) : null;
  const line = f.selected ? new Set(lineage(f.tree, f.selected).map((t) => t.id)) : null;
  const focus = f.selected ? new Set([...line!, ...descendants(f.tree, f.selected).map((t) => t.id)]) : null;
  const [vx0, vx1, vy0, vy1] = f.vp;
  const out: Branch[] = [];
  for (const [id, n] of f.full.nodes) {
    if (n.xFirstOld > xt) continue; // cannot have appeared yet
    const p = pos?.get(id);
    const y = p ? p.y : n.y;
    if (y < vy0 - 2 || y > vy1 + 2) continue;
    const t = f.tree.byId.get(id)!;
    const x1 = Math.min(n.x1, xt);
    if (x1 < vx0 && n.xFirstYoung < vx0) continue;
    if (n.xFirstOld > vx1) continue;
    const par = n.parent ? f.full.nodes.get(n.parent) : undefined;
    const py = par ? (pos?.get(par.id)?.y ?? par.y) : null;
    let alpha = p ? p.alpha : 1;
    let tone: Branch["tone"] = t.last ? "extinct" : "extant";
    if (lost.has(id)) tone = "lost";
    if (focus) { if (line!.has(id)) tone = "focus"; else if (!focus.has(id)) alpha *= 0.28; }
    const range = `${t.first[1]} to ${t.first[0]} Ma`;
    const kids = f.tree.children.get(id) ?? [];
    out.push({ leaf: !kids.some((k) => f.full.nodes.has(k.id) && f.full.nodes.get(k.id)!.xFirstOld <= xt), id, y, py, x0: Math.max(n.x0, n.xFirstOld), x1: Math.max(x1, Math.min(n.x0, xt)), r0: n.xFirstOld, r1: Math.min(n.xFirstYoung, xt), alpha, tone, label: t.common,
      aria: `${t.name}, ${t.common}. First appears ${range}${t.last ? `, last ${t.last[1]} to ${t.last[0]} Ma` : ", still living"}.` });
  }
  return out;
}

export function pickRenderer(visible: number): "svg" | "canvas" | "webgl" {
  return visible > 2500 ? "webgl" : visible > 250 ? "canvas" : "svg";
}

export const TONE = { extant: "#5ec8a8", extinct: "#b39a74", focus: "#ffffff", lost: "#ff6b5a" } as const;
