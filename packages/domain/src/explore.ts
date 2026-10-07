// Search, "what to look at next" recommendations, and the synthetic large phylogeny used to stress the renderer.
import type { TaxonFact } from "./data.ts";
import { rng } from "./rng.ts";
import { lineage, type Tree } from "./tree.ts";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Ranked search over scientific and common names: exact > prefix > word prefix > substring. */
export function search(tree: Tree, q: string, limit = 10): TaxonFact[] {
  const n = norm(q.trim());
  if (!n) return [];
  const score = (t: TaxonFact) => {
    let best = 0;
    for (const s of [t.name, t.common, t.id.replace(/_/g, " ")].map(norm)) {
      if (s === n) best = Math.max(best, 4);
      else if (s.startsWith(n)) best = Math.max(best, 3);
      else if (s.split(/[\s(),-]+/).some((w) => w.startsWith(n))) best = Math.max(best, 2);
      else if (s.includes(n)) best = Math.max(best, 1);
    }
    return best;
  };
  return tree.taxa.map((t) => [t, score(t)] as const).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name)).slice(0, limit).map(([t]) => t);
}

/**
 * Next things to explore after viewing some taxa: unseen taxa close in the tree to what was seen (few steps to a common ancestor),
 * nudged toward eras the visitor has not looked at yet, so a path through the tree spreads out instead of circling.
 */
export function recommend(tree: Tree, viewed: string[], k = 3): TaxonFact[] {
  if (!viewed.length) return [];
  const seen = new Set(viewed);
  const eras = new Set(viewed.map((id) => era(tree.byId.get(id))));
  const path = new Map(viewed.map((id) => [id, lineage(tree, id).map((t) => t.id)]));
  const dist = (a: string, b: string[]) => {
    const la = lineage(tree, a).map((t) => t.id);
    let i = 0;
    while (i < la.length && i < b.length && la[i] === b[i]) i++;
    return la.length - i + (b.length - i);
  };
  return tree.taxa.filter((t) => !seen.has(t.id))
    .map((t) => [t, Math.min(...[...path.values()].map((p) => dist(t.id, p))) - (eras.has(era(t)) ? 0 : 1.5)] as const)
    .sort((a, b) => a[1] - b[1] || a[0].id.localeCompare(b[0].id)).slice(0, k).map(([t]) => t);
}
const era = (t?: TaxonFact) => (!t ? "" : t.first[0] > 538.8 ? "precambrian" : t.first[0] > 251.9 ? "paleozoic" : t.first[0] > 66 ? "mesozoic" : "cenozoic");

/** A random tree with n leaves spread over the Phanerozoic (stress test only; not biology). Consistent with validate(). */
export function syntheticPhylogeny(nLeaves: number, seed = 11): TaxonFact[] {
  const r = rng(seed);
  const out: TaxonFact[] = [{ id: "s0", name: "Synthetic root", common: "", rank: "clade", parent: null, first: [540, 541], last: null, ref: ["ics2023"] }];
  const open = [0];
  while (open.length < nLeaves) {
    const i = Math.floor(r.u() * open.length), p = out[open[i]];
    const start = Math.max(0.05, p.first[0] * r.range(0.82, 0.995));
    for (let c = 0; c < 2; c++) { out.push({ id: `s${out.length}`, name: `Clade s${out.length}`, common: "", rank: "clade", parent: p.id, first: [start * 0.999, start], last: null, ref: ["ics2023"] }); open.push(out.length - 1); }
    open.splice(i, 1);
  }
  // a third of the leaves go extinct; an internal clade is extinct only if all its children are, at the latest child's end
  for (const k of open) if (r.u() < 0.35) { const t = out[k], end = t.first[0] * r.range(0.05, 0.9); t.last = [end, end * 1.0001]; }
  const kids = new Map<string, TaxonFact[]>();
  for (const t of out) if (t.parent) (kids.get(t.parent) ?? kids.set(t.parent, []).get(t.parent)!).push(t);
  for (let i = out.length - 1; i >= 0; i--) {
    const c = kids.get(out[i].id);
    if (c && c.every((x) => x.last)) out[i].last = [Math.max(...c.map((x) => x.last![0])), Math.max(...c.map((x) => x.last![1]))];
  }
  return out;
}
