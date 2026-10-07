// Time-tree layout. x is geological time on a deep-time scale; y is leaf order. Iterative (no recursion), so it also lays out the
// 20,000-leaf stress phylogeny.
import type { TaxonFact } from "./data.ts";
import { mid, type Tree } from "./tree.ts";
import { EARTH_AGE_MA, TIMESCALE, type TimeUnit } from "./data.ts";

/** Deep-time axis: logarithmic in (Ma + 1), so 4.5 billion years and the last 66 million both get room. 0 = Earth's formation, 1 = today. */
export function timeToX(ma: number) {
  return 1 - Math.log10(Math.max(0, ma) + 1) / Math.log10(EARTH_AGE_MA + 1);
}
export function xToTime(x: number) {
  return Math.pow(10, (1 - x) * Math.log10(EARTH_AGE_MA + 1)) - 1;
}

export interface NodeBox { id: string; y: number; x0: number; x1: number; xFirstOld: number; xFirstYoung: number; parent: string | null; depth: number }
export interface Layout { nodes: Map<string, NodeBox>; /** number of rows (leaves + single-branch clades) */ leaves: number; order: string[] }

/** Lay out a tree. `exclude` drops taxa (and their subtrees), e.g. lineages lost in an extinction for the after-view. */
export function layout(tree: Tree, opts: { exclude?: Set<string>; until?: number } = {}): Layout {
  const ex = opts.exclude ?? new Set<string>(), until = opts.until ?? 0;
  const nodes = new Map<string, NodeBox>();
  const order: string[] = [];
  // pass 1: depth-first order, leaves get consecutive y
  const stack: { t: TaxonFact; depth: number }[] = [{ t: tree.root, depth: 0 }];
  const post: { t: TaxonFact; depth: number }[] = [];
  while (stack.length) {
    const s = stack.pop()!;
    if (ex.has(s.t.id)) continue;
    post.push(s);
    order.push(s.t.id);
    const kids = (tree.children.get(s.t.id) ?? []).filter((c) => !ex.has(c.id));
    for (let i = kids.length - 1; i >= 0; i--) stack.push({ t: kids[i], depth: s.depth + 1 });
  }
  // pass 2: create boxes. Leaves AND single-branch clades get consecutive rows in pre-order (so a chain like mammals > primates >
  // humans is three rows, not three bars on one row); clades with two or more branches sit at the mean of their children.
  for (const { t, depth } of post)
    nodes.set(t.id, { id: t.id, y: 0, x0: timeToX(mid(t.first)), x1: timeToX(t.last ? mid(t.last) : until), xFirstOld: timeToX(t.first[1]), xFirstYoung: timeToX(t.first[0]), parent: t.parent, depth });
  const kidsOf = (id: string) => (tree.children.get(id) ?? []).filter((c) => nodes.has(c.id));
  const rowIds = order.filter((id) => kidsOf(id).length < 2);
  rowIds.forEach((id, k) => (nodes.get(id)!.y = k));
  for (let i = post.length - 1; i >= 0; i--) {
    const kids = kidsOf(post[i].t.id);
    if (kids.length >= 2) nodes.get(post[i].t.id)!.y = kids.reduce((s, c) => s + nodes.get(c.id)!.y, 0) / kids.length;
  }
  return { nodes, leaves: rowIds.length, order };
}

/** Linear blend of two layouts (same ids) for the extinction collapse; ids missing from `b` shrink to their parent. */
export function blend(a: Layout, b: Layout, f: number): Map<string, { y: number; x1: number; alpha: number }> {
  const out = new Map<string, { y: number; x1: number; alpha: number }>();
  for (const [id, na] of a.nodes) {
    const nb = b.nodes.get(id);
    if (nb) out.set(id, { y: na.y + (nb.y - na.y) * f, x1: na.x1 + (nb.x1 - na.x1) * f, alpha: 1 });
    else {
      let p = na.parent;
      while (p && !b.nodes.has(p)) p = a.nodes.get(p)?.parent ?? null;
      const py = p ? b.nodes.get(p)!.y : na.y;
      out.set(id, { y: na.y + (py - na.y) * f, x1: na.x1, alpha: 1 - f });
    }
  }
  return out;
}

export function unitAt(ma: number, level: TimeUnit["level"]) {
  return TIMESCALE.find((u) => u.level === level && ma <= u.start && ma >= u.end) ?? null;
}

/** Ma with sensible precision and units: "4.54 billion years ago", "66.0 million years ago", "315,000 years ago". */
export function ago(ma: number) {
  if (ma >= 1000) return `${(ma / 1000).toFixed(2)} billion years ago`;
  if (ma >= 1) return `${ma.toFixed(ma >= 100 ? 0 : 1)} million years ago`;
  if (ma > 0) return `${Math.round(ma * 1e6).toLocaleString("en-US")} years ago`;
  return "today";
}
export const rangeText = (r: [number, number]) => (r[0] === r[1] ? ago(r[0]) : `${ago(r[1]).replace(" ago", "")} to ${ago(r[0])}`);
