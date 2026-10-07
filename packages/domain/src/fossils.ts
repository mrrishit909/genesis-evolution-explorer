// SYNTHETIC fossil occurrences: generated from each taxon's range and placed on the simplified continents, so the map and the
// queries have something to work on. They are not real finds and carry no real locality or formation names.
import type { TaxonFact } from "./data.ts";
import { BLOCKS, blockAt } from "./paleo.ts";
import { rng } from "./rng.ts";
import { descendants, type Tree } from "./tree.ts";

export interface Fossil { id: string; taxon: string; minAge: number; maxAge: number; lon: number; lat: number; formation: string }

export function generateFossils(tree: Tree, seed = 5): Fossil[] {
  const r = rng(seed), out: Fossil[] = [];
  for (const t of tree.taxa) {
    if (t.first[1] > 600) continue; // microbial and early eukaryote records are not point occurrences here
    const youngest = t.last ? t.last[0] : 0, oldest = t.first[0];
    const n = 4 + Math.round(Math.log2(1 + (oldest - youngest)) * 1.5);
    for (let k = 0; k < n; k++) {
      const age = youngest + (oldest - youngest) * r.u();
      const span = Math.min(5, 0.5 + age * 0.01);
      const b = r.pick(BLOCKS), [cx, cy] = blockAt(b, 0);
      const a = r.range(0, 2 * Math.PI), q = Math.sqrt(r.u()) * 0.9;
      out.push({ id: `${t.id}-${k}`, taxon: t.id, minAge: +Math.max(youngest, age - span / 2).toFixed(2), maxAge: +Math.min(t.first[1], age + span / 2).toFixed(2),
        lon: +(((cx + Math.cos(a) * b.rx * q + 540) % 360) - 180).toFixed(2), lat: +Math.max(-89.5, Math.min(89.5, cy + Math.sin(a) * b.ry * q)).toFixed(2), formation: `Formation ${String.fromCharCode(65 + (k % 26))}-${t.id.length}${k}` });
    }
  }
  return out;
}

export interface FossilQuery { taxon?: string; includeDescendants?: boolean; ageMin?: number; ageMax?: number; bbox?: [number, number, number, number] }
/** Occurrences whose age interval overlaps [ageMin, ageMax] and whose present-day position is inside bbox (lon0, lat0, lon1, lat1; may cross 180). */
export function queryFossils(fossils: Fossil[], tree: Tree, q: FossilQuery): Fossil[] {
  const ids = q.taxon ? new Set([q.taxon, ...(q.includeDescendants === false ? [] : descendants(tree, q.taxon).map((t: TaxonFact) => t.id))]) : null;
  const inBox = (f: Fossil) => {
    if (!q.bbox) return true;
    const [x0, y0, x1, y1] = q.bbox;
    const inLon = x0 <= x1 ? f.lon >= x0 && f.lon <= x1 : f.lon >= x0 || f.lon <= x1;
    return inLon && f.lat >= y0 && f.lat <= y1;
  };
  return fossils.filter((f) => (!ids || ids.has(f.taxon)) && (q.ageMin === undefined || f.maxAge >= q.ageMin) && (q.ageMax === undefined || f.minAge <= q.ageMax) && inBox(f));
}
