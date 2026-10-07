// The tree as a graph: indexes, integrity checks, lineage and descendant queries, and what is alive at a given time.
import { EXTINCTIONS, SOURCES, TAXA, type ExtinctionFact, type Range, type TaxonFact } from "./data.ts";

export const mid = (r: Range) => (r[0] + r[1]) / 2;

export interface Tree {
  taxa: TaxonFact[];
  byId: Map<string, TaxonFact>;
  children: Map<string, TaxonFact[]>;
  root: TaxonFact;
}

export function buildTree(taxa: TaxonFact[] = TAXA): Tree {
  const byId = new Map(taxa.map((t) => [t.id, t]));
  const children = new Map<string, TaxonFact[]>(taxa.map((t) => [t.id, []]));
  for (const t of taxa) if (t.parent) children.get(t.parent)?.push(t);
  for (const c of children.values()) c.sort((a, b) => b.first[1] - a.first[1] || a.id.localeCompare(b.id));
  const roots = taxa.filter((t) => t.parent === null);
  return { taxa, byId, children, root: roots[0] };
}

/** Every problem that would make the tree wrong: missing parents, cycles, several roots, unknown sources, impossible dates. */
export function validate(tree: Tree, sources = SOURCES, events: ExtinctionFact[] = EXTINCTIONS): string[] {
  const errs: string[] = [];
  const known = new Set(sources.map((s) => s.key));
  const roots = tree.taxa.filter((t) => t.parent === null);
  if (roots.length !== 1) errs.push(`expected one root, found ${roots.length}`);
  if (tree.byId.size !== tree.taxa.length) errs.push("duplicate taxon ids");
  for (const t of tree.taxa) {
    if (t.parent !== null && !tree.byId.has(t.parent)) errs.push(`${t.id}: parent ${t.parent} missing`);
    if (!t.ref.length) errs.push(`${t.id}: no source`);
    for (const r of t.ref) if (!known.has(r)) errs.push(`${t.id}: unknown source ${r}`);
    if (!(t.first[0] <= t.first[1])) errs.push(`${t.id}: first-appearance range reversed`);
    if (t.last && !(t.last[0] <= t.last[1])) errs.push(`${t.id}: last-appearance range reversed`);
    if (t.last && t.first[1] < t.last[0]) errs.push(`${t.id}: disappears before it can appear`);
    // walk up: detects cycles and checks the time rules against every ancestor
    const seen = new Set<string>([t.id]);
    let p = t.parent ? tree.byId.get(t.parent) : undefined;
    while (p) {
      if (seen.has(p.id)) { errs.push(`${t.id}: cycle through ${p.id}`); break; }
      seen.add(p.id);
      p = p.parent ? tree.byId.get(p.parent) : undefined;
    }
    const parent = t.parent ? tree.byId.get(t.parent) : undefined;
    if (parent) {
      // a descendant cannot appear before the earliest its ancestor can have appeared
      if (t.first[1] > parent.first[1]) errs.push(`${t.id}: may appear (${t.first[1]} Ma) before its parent ${parent.id} can (${parent.first[1]} Ma)`);
      // a clade cannot outlive the larger clade that contains it
      if (parent.last && (!t.last || t.last[0] > parent.last[1])) errs.push(`${t.id}: outlives its parent ${parent.id}`);
    }
  }
  for (const e of events) {
    if (!(e.age[0] <= e.age[1])) errs.push(`${e.id}: age range reversed`);
    for (const r of e.ref) if (!known.has(r)) errs.push(`${e.id}: unknown source ${r}`);
    if (!(e.estimatedLossPct > 0 && e.estimatedLossPct <= 100)) errs.push(`${e.id}: loss estimate out of range`);
  }
  return errs;
}

/** Root-to-taxon path. */
export function lineage(tree: Tree, id: string): TaxonFact[] {
  const out: TaxonFact[] = [];
  let t = tree.byId.get(id);
  while (t) { out.unshift(t); t = t.parent ? tree.byId.get(t.parent) : undefined; }
  return out;
}

export function descendants(tree: Tree, id: string): TaxonFact[] {
  const out: TaxonFact[] = [];
  const stack = [...(tree.children.get(id) ?? [])];
  while (stack.length) { const t = stack.pop()!; out.push(t); stack.push(...(tree.children.get(t.id) ?? [])); }
  return out;
}

export type Presence = "not-yet" | "maybe-appearing" | "alive" | "maybe-gone" | "gone";
/** What the evidence says about a taxon at time t (Ma), keeping the date ranges honest. */
export function presence(t: TaxonFact, at: number): Presence {
  if (at > t.first[1]) return "not-yet";
  if (at > t.first[0]) return "maybe-appearing";
  if (!t.last || at > t.last[1]) return "alive";
  if (at >= t.last[0]) return "maybe-gone";
  return "gone";
}

export function aliveAt(tree: Tree, at: number) {
  return tree.taxa.filter((t) => { const p = presence(t, at); return p === "alive" || p === "maybe-appearing" || p === "maybe-gone"; });
}

/** Taxa whose last appearance falls on an extinction event (ranges overlap, within a tolerance in Myr). */
export function lostAt(tree: Tree, e: ExtinctionFact, tolMyr = 0.5) {
  return tree.taxa.filter((t) => t.last && t.last[0] <= e.age[1] + tolMyr && t.last[1] >= e.age[0] - tolMyr);
}
/** Lineages that cross the event and continue. */
export function survivorsOf(tree: Tree, e: ExtinctionFact) {
  const lost = new Set(lostAt(tree, e).map((t) => t.id));
  return tree.taxa.filter((t) => !lost.has(t.id) && presence(t, e.age[1] + 0.01) !== "not-yet" && (!t.last || t.last[0] < e.age[0]));
}

export function nearestExtinction(at: number, windowMyr: number, events = EXTINCTIONS) {
  return events.find((e) => at <= e.age[1] + windowMyr && at >= e.age[0] - windowMyr) ?? null;
}
